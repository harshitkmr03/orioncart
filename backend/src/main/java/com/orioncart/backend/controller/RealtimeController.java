package com.orioncart.backend.controller;

import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.RealtimeEventService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;

@RestController
@RequestMapping("/api/realtime")
public class RealtimeController {

    @Autowired
    private AuthService authService;

    @Autowired
    private RealtimeEventService realtimeEventService;

    @PostMapping("/ticket")
    public Map<String, String> issueStreamTicket(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        Long userId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        return Map.of("ticket", authService.createSseTicket(userId));
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamEvents(
            @RequestHeader(value = "X-Auth-Token", required = false) String headerToken,
            @RequestParam(value = "token", required = false) String queryToken) {
        String effectiveToken = (headerToken != null && !headerToken.isBlank()) ? headerToken : queryToken;
        Long userId = authService.getUserIdForToken(effectiveToken)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        return realtimeEventService.subscribeUser(userId);
    }
}
