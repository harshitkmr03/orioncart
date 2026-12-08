package com.orioncart.backend.controller;

import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.ShopService;
import com.orioncart.backend.service.StoreHoldService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/holds")
public class StoreHoldController {

    @Autowired private StoreHoldService storeHoldService;
    @Autowired private ShopService shopService;
    @Autowired private AuthService authService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> requestHold(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestBody Map<String, Object> body) {
        Long callerId = requireUser(token);
        if (body == null || body.get("productId") == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "productId is required");
        }
        Long productId = ((Number) body.get("productId")).longValue();
        int quantity = body.get("quantity") != null ? ((Number) body.get("quantity")).intValue() : 1;
        String note = body.get("note") != null ? body.get("note").toString() : null;
        return storeHoldService.requestHold(callerId, productId, quantity, note);
    }

    @GetMapping("/my")
    public List<Map<String, Object>> getMyHolds(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return storeHoldService.getCustomerHolds(requireUser(token));
    }

    @GetMapping("/shop/{shopId}")
    public List<Map<String, Object>> getShopHolds(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long shopId) {
        Long callerId = requireUser(token);
        shopService.verifyOwnership(shopId, callerId);
        return storeHoldService.getShopHolds(shopId);
    }

    @PostMapping("/{id}/confirm")
    public Map<String, Object> confirmHold(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        return storeHoldService.confirmHold(id, requireUser(token));
    }

    @PostMapping("/{id}/reject")
    public Map<String, Object> rejectHold(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        return storeHoldService.rejectHold(id, requireUser(token));
    }

    private Long requireUser(String token) {
        return authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
    }
}
