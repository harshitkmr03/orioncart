package com.orioncart.backend.service;

import com.orioncart.backend.dto.DisputeRequest;
import com.orioncart.backend.dto.DisputeResponse;
import com.orioncart.backend.model.Dispute;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.DisputeRepository;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class DisputeService {

    @Autowired
    private DisputeRepository disputeRepository;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private NotificationService notificationService;

    public DisputeResponse createDispute(Long customerId, DisputeRequest request) {
        if (request == null || request.getOrderId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order id is required");
        }
        if (request.getReason() == null || request.getReason().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dispute reason is required");
        }
        if (disputeRepository.existsByOrder_IdAndCustomer_Id(request.getOrderId(), customerId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A dispute already exists for this order");
        }

        Order order = orderRepository.findById(request.getOrderId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
        if (order.getCustomer() == null || !customerId.equals(order.getCustomer().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This order does not belong to you");
        }
        Order.OrderStatus status = order.getStatus();
        if (status != Order.OrderStatus.DELIVERED
                && status != Order.OrderStatus.COLLECTED
                && status != Order.OrderStatus.COMPLETED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Disputes can only be raised after delivery or collection");
        }
        if (order.getCreatedAt() == null || order.getCreatedAt().isBefore(LocalDateTime.now().minusHours(24))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Disputes must be raised within 24 hours of delivery");
        }

        Shop shop = resolveDisputeShop(order, request.getShopId());
        User customer = userRepository.findById(customerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found"));

        Dispute dispute = new Dispute();
        dispute.setOrder(order);
        dispute.setCustomer(customer);
        dispute.setShop(shop);
        dispute.setReason(request.getReason().trim());
        dispute.setDescription(request.getDescription() == null ? null : request.getDescription().trim());
        dispute.setEvidenceImageUrls(request.getEvidenceImageUrls());
        dispute.setStatus("OPEN");
        dispute.setRefundIssued(false);
        dispute.setRaisedAt(LocalDateTime.now());

        Dispute saved = disputeRepository.save(dispute);
        notificationService.notifyDisputeCreated(
                shop != null && shop.getOwner() != null ? shop.getOwner().getId() : null,
                customerId,
                order.getId()
        );
        return toResponse(saved);
    }

    public List<DisputeResponse> getCustomerDisputes(Long customerId, Long orderId) {
        List<Dispute> disputes = orderId == null
                ? disputeRepository.findByCustomer_IdOrderByRaisedAtDesc(customerId)
                : disputeRepository.findByCustomer_IdAndOrder_IdOrderByRaisedAtDesc(customerId, orderId);
        return disputes.stream().map(this::toResponse).toList();
    }

    public List<DisputeResponse> getShopDisputes(Long shopId, Long sellerId) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
        if (sellerId == null || shop.getOwner() == null || !sellerId.equals(shop.getOwner().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this shop");
        }
        return disputeRepository.findByShop_IdOrderByRaisedAtDesc(shopId).stream()
                .map(this::toResponse)
                .toList();
    }

    public DisputeResponse respondToDispute(Long disputeId, Long sellerId, String responseText, boolean resolve, boolean issueRefund) {
        if (responseText == null || responseText.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Response text is required");
        }
        Dispute dispute = disputeRepository.findById(disputeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Dispute not found"));
        Shop shop = dispute.getShop();
        if (sellerId == null || shop == null || shop.getOwner() == null || !sellerId.equals(shop.getOwner().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this shop");
        }

        dispute.setShopkeeperResponse(responseText.trim());
        dispute.setShopkeeperRespondedAt(LocalDateTime.now());
        if (resolve || issueRefund) {
            dispute.setStatus("RESOLVED");
            dispute.setResolvedAt(LocalDateTime.now());
            if (issueRefund) {
                applyDisputeRefund(dispute);
            }
        } else if ("OPEN".equalsIgnoreCase(dispute.getStatus())) {
            dispute.setStatus("IN_REVIEW");
        }

        Dispute saved = disputeRepository.save(dispute);
        if (saved.getCustomer() != null) {
            notificationService.createNotification(
                    saved.getCustomer().getId(),
                    NotificationService.TYPE_DISPUTE,
                    "Dispute #" + saved.getId() + " updated",
                    (resolve || issueRefund ? "Seller resolved your dispute" : "Seller responded to your dispute")
                            + (issueRefund ? " and issued a refund." : "."),
                    "/account"
            );
        }
        return toResponse(saved);
    }

    public List<DisputeResponse> getAllDisputesForAdmin() {
        return disputeRepository.findAllByOrderByRaisedAtDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    public DisputeResponse resolveDisputeByAdmin(Long disputeId, String resolution, String targetStatus, boolean issueRefund) {
        Dispute dispute = disputeRepository.findById(disputeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Dispute not found"));
        dispute.setAdminResolution(resolution == null || resolution.isBlank() ? "Resolved by platform admin" : resolution.trim());
        String nextStatus = (targetStatus == null || targetStatus.isBlank()) ? "RESOLVED" : targetStatus.trim().toUpperCase();
        dispute.setStatus(nextStatus);
        dispute.setResolvedAt(LocalDateTime.now());
        if (issueRefund) {
            applyDisputeRefund(dispute);
        }

        Dispute saved = disputeRepository.save(dispute);
        if (saved.getCustomer() != null) {
            notificationService.createNotification(
                    saved.getCustomer().getId(),
                    NotificationService.TYPE_DISPUTE,
                    "Dispute #" + saved.getId() + " " + nextStatus.toLowerCase(),
                    dispute.getAdminResolution() + (issueRefund ? " (Refund issued)" : ""),
                    "/account"
            );
        }
        return toResponse(saved);
    }

    private void applyDisputeRefund(Dispute dispute) {
        dispute.setRefundIssued(Boolean.TRUE);
        Order order = dispute.getOrder();
        if (order != null) {
            order.setPaymentStatus("REFUNDED");
            orderRepository.save(order);
            paymentRepository.findFirstByOrderIdOrderByCreatedAtDesc(order.getId()).ifPresent(payment -> {
                payment.setStatus("REFUNDED");
                payment.setUpdatedAt(OffsetDateTime.now());
                paymentRepository.save(payment);
            });
        }
    }

    private Shop resolveDisputeShop(Order order, Long requestedShopId) {
        Set<Long> shopIds = order.getItems() == null ? Set.of() : order.getItems().stream()
                .map(item -> item.getShopId())
                .filter(id -> id != null)
                .collect(Collectors.toSet());

        Long shopId = requestedShopId;
        if (shopId == null) {
            if (shopIds.size() > 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please specify which shop the dispute is for");
            }
            shopId = shopIds.stream().findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order does not contain a disputable shop"));
        }

        Long finalShopId = shopId;
        if (!shopIds.isEmpty() && !shopIds.contains(finalShopId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selected shop does not match this order");
        }

        return shopRepository.findById(finalShopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
    }

    private DisputeResponse toResponse(Dispute dispute) {
        String customerName = dispute.getCustomer() != null
                ? (dispute.getCustomer().getName() != null && !dispute.getCustomer().getName().isBlank()
                        ? dispute.getCustomer().getName()
                        : dispute.getCustomer().getEmail())
                : null;
        return new DisputeResponse(
                dispute.getId(),
                dispute.getOrder() != null ? dispute.getOrder().getId() : null,
                dispute.getShop() != null ? dispute.getShop().getId() : null,
                dispute.getShop() != null ? dispute.getShop().getName() : null,
                customerName,
                dispute.getReason(),
                dispute.getDescription(),
                dispute.getEvidenceImageUrls(),
                dispute.getStatus(),
                dispute.getShopkeeperResponse(),
                dispute.getAdminResolution(),
                dispute.getRefundIssued(),
                dispute.getRaisedAt(),
                dispute.getResolvedAt()
        );
    }

    private String joinEvidence(List<String> urls) {
        if (urls == null || urls.isEmpty()) {
            return null;
        }
        return urls.stream()
                .filter(value -> value != null && !value.isBlank())
                .limit(3)
                .collect(Collectors.joining("\n"));
    }

    private List<String> splitEvidence(String stored) {
        if (stored == null || stored.isBlank()) {
            return List.of();
        }
        return java.util.Arrays.stream(stored.split("\\n"))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .toList();
    }
}

