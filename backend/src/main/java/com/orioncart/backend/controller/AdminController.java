package com.orioncart.backend.controller;

import com.orioncart.backend.dto.DisputeResponse;
import com.orioncart.backend.model.Coupon;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.DisputeRepository;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import com.orioncart.backend.service.CouponService;
import com.orioncart.backend.service.DisputeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    @Autowired private UserRepository userRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private DisputeRepository disputeRepository;
    @Autowired private DisputeService disputeService;
    @Autowired private CouponService couponService;
    @Autowired(required = false) private com.orioncart.backend.service.OutboxService outboxService;

    @GetMapping("/overview")
    public Map<String, Object> getPlatformOverview() {
        long totalUsers = userRepository.count();
        long totalShops = shopRepository.count();
        long verifiedShops = shopRepository.countVerifiedOrDefaultShops();
        long totalOrders = orderRepository.count();
        double grossRevenue = orderRepository.sumNonCancelledRevenue();
        long openDisputes = disputeRepository.countOpenDisputes();

        return Map.of(
                "totalUsers", totalUsers,
                "totalShops", totalShops,
                "verifiedShops", verifiedShops,
                "totalOrders", totalOrders,
                "grossRevenue", Math.round(grossRevenue * 100.0) / 100.0,
                "openDisputes", openDisputes
        );
    }

    @GetMapping("/shops")
    public ResponseEntity<List<Shop>> listAllShops(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        if (page != null) {
            int p = Math.max(0, page);
            int s = Math.min(100, Math.max(1, size == null ? 20 : size));
            var result = shopRepository.findAll(PageRequest.of(p, s));
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(result.getTotalElements()))
                    .header("X-Total-Pages", String.valueOf(result.getTotalPages()))
                    .body(result.getContent());
        }
        return ResponseEntity.ok(shopRepository.findAll());
    }

    @PutMapping("/shops/{shopId}/verify")
    public Shop setShopVerified(@PathVariable Long shopId, @RequestParam(defaultValue = "true") boolean verified) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
        shop.setVerified(verified);
        return shopRepository.save(shop);
    }

    @GetMapping("/disputes")
    public ResponseEntity<List<DisputeResponse>> getAllDisputes(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        List<DisputeResponse> all = disputeService.getAllDisputesForAdmin();
        if (page != null) {
            int p = Math.max(0, page);
            int s = Math.min(100, Math.max(1, size == null ? 20 : size));
            int from = Math.min(p * s, all.size());
            int to = Math.min(from + s, all.size());
            int totalPages = (int) Math.ceil((double) all.size() / s);
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(all.size()))
                    .header("X-Total-Pages", String.valueOf(totalPages))
                    .body(all.subList(from, to));
        }
        return ResponseEntity.ok(all);
    }

    @PutMapping("/disputes/{id}/resolve")
    public DisputeResponse resolveDispute(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        String resolution = body != null && body.get("resolution") != null ? String.valueOf(body.get("resolution")) : "";
        String status = body != null && body.get("status") != null ? String.valueOf(body.get("status")) : "RESOLVED";
        boolean issueRefund = body != null && Boolean.TRUE.equals(body.get("issueRefund"));
        return disputeService.resolveDisputeByAdmin(id, resolution, status, issueRefund);
    }

    @GetMapping("/coupons")
    public List<Coupon> getAllCoupons() {
        return couponService.getAllCoupons();
    }

    @PostMapping("/coupons")
    @ResponseStatus(HttpStatus.CREATED)
    public Coupon createPlatformCoupon(@RequestBody Coupon coupon) {
        return couponService.createCoupon(coupon, "PLATFORM", null);
    }

    @PutMapping("/coupons/{id}/toggle")
    public Coupon togglePlatformCoupon(@PathVariable Long id) {
        return couponService.toggleCoupon(id, null, true, shopRepository);
    }

    @GetMapping("/outbox")
    public Map<String, Object> getOutboxStatus() {
        if (outboxService == null) {
            return Map.of("pendingCount", 0, "publishedCount", 0, "deadLetterCount", 0, "events", List.of());
        }
        return outboxService.getAdminSummary();
    }

    @PostMapping("/outbox/{id}/retry")
    public com.orioncart.backend.model.OutboxEvent retryOutboxEvent(@PathVariable Long id) {
        if (outboxService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Outbox service unavailable");
        }
        try {
            return outboxService.retryEvent(id);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage());
        }
    }
}
