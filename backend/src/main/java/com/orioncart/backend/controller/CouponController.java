package com.orioncart.backend.controller;

import com.orioncart.backend.dto.CouponValidationResponse;
import com.orioncart.backend.model.Coupon;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.CouponService;
import com.orioncart.backend.service.ShopService;
import com.orioncart.backend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/coupons")
@CrossOrigin(origins = "*")
public class CouponController {

    @Autowired
    private CouponService couponService;

    @Autowired
    private AuthService authService;

    @Autowired
    private ShopService shopService;

    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private UserService userService;

    @GetMapping("/validate")
    public CouponValidationResponse validateCoupon(
            @RequestParam String code,
            @RequestParam double subtotal,
            @RequestParam(required = false) String shopIds
    ) {
        Set<Long> parsedShopIds = shopIds == null || shopIds.isBlank()
                ? Set.of()
                : Arrays.stream(shopIds.split(","))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .map(Long::parseLong)
                .collect(Collectors.toSet());

        return couponService.validateCoupon(code, subtotal, parsedShopIds);
    }

    @GetMapping("/shop/{shopId}")
    public List<Coupon> getShopCoupons(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long shopId) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        shopService.verifyOwnership(shopId, callerId);
        return couponService.getShopCoupons(shopId);
    }

    @PostMapping("/shop/{shopId}")
    @ResponseStatus(HttpStatus.CREATED)
    public Coupon createShopCoupon(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long shopId,
            @RequestBody Coupon coupon) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        shopService.verifyOwnership(shopId, callerId);
        return couponService.createCoupon(coupon, "SHOP", shopId);
    }

    @PutMapping("/{id}/toggle")
    public Coupon toggleCoupon(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        boolean isAdmin = userService.findById(callerId)
                .map(u -> u.getRole() == User.Role.ADMIN)
                .orElse(false);
        return couponService.toggleCoupon(id, callerId, isAdmin, shopRepository);
    }
}

