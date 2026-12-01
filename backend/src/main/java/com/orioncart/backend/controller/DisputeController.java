package com.orioncart.backend.controller;

import com.orioncart.backend.dto.DisputeRequest;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.DisputeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/disputes")
@CrossOrigin(origins = "*")
public class DisputeController {

    @Autowired
    private DisputeService disputeService;

    @Autowired
    private AuthService authService;

    @PostMapping
    public ResponseEntity<?> createDispute(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestBody DisputeRequest request
    ) {
        return authService.getUserIdForToken(token)
                .<ResponseEntity<?>>map(userId -> ResponseEntity.ok(disputeService.createDispute(userId, request)))
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("message", "Authentication required")));
    }

    @GetMapping
    public ResponseEntity<?> getMyDisputes(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestParam(required = false) Long orderId
    ) {
        return authService.getUserIdForToken(token)
                .<ResponseEntity<?>>map(userId -> ResponseEntity.ok(disputeService.getCustomerDisputes(userId, orderId)))
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("message", "Authentication required")));
    }

    @GetMapping("/shop/{shopId}")
    public ResponseEntity<?> getShopDisputes(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long shopId
    ) {
        return authService.getUserIdForToken(token)
                .<ResponseEntity<?>>map(sellerId -> ResponseEntity.ok(disputeService.getShopDisputes(shopId, sellerId)))
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("message", "Authentication required")));
    }

    @PutMapping("/{id}/respond")
    public ResponseEntity<?> respondToDispute(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body
    ) {
        return authService.getUserIdForToken(token)
                .<ResponseEntity<?>>map(sellerId -> {
                    String response = body != null && body.get("response") != null ? String.valueOf(body.get("response")) : "";
                    boolean resolve = body != null && Boolean.TRUE.equals(body.get("resolve"));
                    boolean issueRefund = body != null && Boolean.TRUE.equals(body.get("issueRefund"));
                    return ResponseEntity.ok(disputeService.respondToDispute(id, sellerId, response, resolve, issueRefund));
                })
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("message", "Authentication required")));
    }
}

