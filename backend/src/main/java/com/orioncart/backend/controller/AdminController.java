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
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@CrossOrigin(origins = "*")
public class AdminController {

    @Autowired private UserRepository userRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private DisputeRepository disputeRepository;
    @Autowired private DisputeService disputeService;
    @Autowired private CouponService couponService;

    @GetMapping("/overview")
    public Map<String, Object> getPlatformOverview() {
        long totalUsers = userRepository.count();
        long totalShops = shopRepository.count();
        long verifiedShops = shopRepository.findAll().stream().filter(s -> !Boolean.FALSE.equals(s.getVerified())).count();
        long totalOrders = orderRepository.count();
        double grossRevenue = orderRepository.findAll().stream()
                .filter(o -> o.getStatus() != com.orioncart.backend.model.Order.OrderStatus.CANCELLED)
                .mapToDouble(com.orioncart.backend.model.Order::getTotalAmount)
                .sum();
        long openDisputes = disputeRepository.findAllByOrderByRaisedAtDesc().stream()
                .filter(d -> "OPEN".equalsIgnoreCase(d.getStatus()) || "IN_REVIEW".equalsIgnoreCase(d.getStatus()))
                .count();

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
    public List<Shop> listAllShops() {
        return shopRepository.findAll();
    }

    @PutMapping("/shops/{shopId}/verify")
    public Shop setShopVerified(@PathVariable Long shopId, @RequestParam(defaultValue = "true") boolean verified) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
        shop.setVerified(verified);
        return shopRepository.save(shop);
    }

    @GetMapping("/disputes")
    public List<DisputeResponse> getAllDisputes() {
        return disputeService.getAllDisputesForAdmin();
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
}
