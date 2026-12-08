package com.orioncart.backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.orioncart.backend.model.OutboxEvent;
import com.orioncart.backend.repository.OutboxEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class OutboxService {

    private static final Logger log = LoggerFactory.getLogger(OutboxService.class);

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Value("${notification.service.url:http://localhost:7071}")
    private String notificationServiceUrl;

    @Value("${outbox.hmac-secret:orioncart-outbox-dev-secret}")
    private String hmacSecret;

    @Value("${outbox.relay.enabled:true}")
    private boolean relayEnabled;

    @Value("${outbox.relay.max-retries:5}")
    private int maxRetries;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private RestTemplate restTemplate = createDefaultRestTemplate();

    private static RestTemplate createDefaultRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(1500);
        factory.setReadTimeout(2500);
        return new RestTemplate(factory);
    }

    void setRestTemplate(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    @Transactional
    public OutboxEvent enqueue(String aggregateType, String aggregateId, String eventType, Map<String, Object> payload) {
        OutboxEvent event = new OutboxEvent();
        event.setEventId(UUID.randomUUID().toString());
        event.setAggregateType(aggregateType);
        event.setAggregateId(aggregateId);
        event.setEventType(eventType);
        event.setStatus(OutboxEvent.OutboxStatus.PENDING);
        event.setRetryCount(0);
        event.setCreatedAt(OffsetDateTime.now());
        event.setNextAttemptAt(OffsetDateTime.now());
        try {
            event.setPayloadJson(objectMapper.writeValueAsString(payload != null ? payload : Map.of()));
        } catch (Exception ex) {
            event.setPayloadJson("{}");
        }
        return outboxEventRepository.save(event);
    }

    @Scheduled(fixedDelayString = "${outbox.relay.interval-ms:4000}")
    @Transactional
    public void relayPendingEvents() {
        if (!relayEnabled) {
            return;
        }
        List<OutboxEvent> due = outboxEventRepository.findDueEvents(
                OutboxEvent.OutboxStatus.PENDING,
                OffsetDateTime.now(),
                PageRequest.of(0, 20)
        );
        for (OutboxEvent event : due) {
            dispatchSingle(event);
        }
    }

    @Transactional
    public OutboxEvent retryEvent(Long id) {
        OutboxEvent event = outboxEventRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Outbox event not found: " + id));
        event.setStatus(OutboxEvent.OutboxStatus.PENDING);
        event.setNextAttemptAt(OffsetDateTime.now());
        event.setLastError(null);
        return dispatchSingle(event);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAdminSummary() {
        return Map.of(
                "pendingCount", outboxEventRepository.countByStatus(OutboxEvent.OutboxStatus.PENDING),
                "publishedCount", outboxEventRepository.countByStatus(OutboxEvent.OutboxStatus.PUBLISHED),
                "deadLetterCount", outboxEventRepository.countByStatus(OutboxEvent.OutboxStatus.DEAD_LETTER),
                "events", outboxEventRepository.findTop50ByOrderByCreatedAtDesc()
        );
    }

    OutboxEvent dispatchSingle(OutboxEvent event) {
        try {
            Map<String, Object> envelope = new LinkedHashMap<>();
            envelope.put("eventId", event.getEventId());
            envelope.put("aggregateType", event.getAggregateType());
            envelope.put("aggregateId", event.getAggregateId());
            envelope.put("eventType", event.getEventType());
            envelope.put("payload", objectMapper.readTree(event.getPayloadJson()));
            envelope.put("createdAt", event.getCreatedAt().toString());

            String bodyJson = objectMapper.writeValueAsString(envelope);
            String signature = computeSignature(bodyJson);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("X-Service-Signature", signature);
            headers.set("Idempotency-Key", event.getEventId());

            String targetUrl = notificationServiceUrl.replaceAll("/+$", "") + "/events";
            ResponseEntity<String> response = restTemplate.postForEntity(
                    targetUrl,
                    new HttpEntity<>(bodyJson, headers),
                    String.class
            );
            if (!response.getStatusCode().is2xxSuccessful()) {
                throw new IllegalStateException("Notification service HTTP " + response.getStatusCode().value());
            }

            event.setStatus(OutboxEvent.OutboxStatus.PUBLISHED);
            event.setPublishedAt(OffsetDateTime.now());
            event.setLastError(null);
        } catch (Exception ex) {
            int nextRetries = event.getRetryCount() + 1;
            event.setRetryCount(nextRetries);
            String msg = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
            event.setLastError(msg.length() > 480 ? msg.substring(0, 480) : msg);
            if (nextRetries >= Math.max(1, maxRetries)) {
                event.setStatus(OutboxEvent.OutboxStatus.DEAD_LETTER);
                log.warn("Outbox event {} moved to DEAD_LETTER after {} attempts: {}", event.getEventId(), nextRetries, event.getLastError());
            } else {
                long backoffSeconds = Math.min(300L, 5L * (1L << Math.min(6, nextRetries - 1)));
                event.setNextAttemptAt(OffsetDateTime.now().plusSeconds(backoffSeconds));
                log.debug("Deferred outbox event {} retry #{}: {}", event.getEventId(), nextRetries, event.getLastError());
            }
        }
        return outboxEventRepository.save(event);
    }

    public String computeSignature(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to sign outbox payload", ex);
        }
    }
}
