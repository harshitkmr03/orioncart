package com.orioncart.backend.controller;

import com.orioncart.backend.dto.OrderSlipDTO;
import com.orioncart.backend.dto.OrderDTO;
import com.orioncart.backend.mapper.OrderMapper;
import org.springframework.http.ResponseEntity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.Map;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.UserService;
import com.orioncart.backend.model.User;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.service.OrderService;
import com.orioncart.backend.service.SellerInsightsService;
import com.orioncart.backend.service.ShopService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private static final Logger log = LoggerFactory.getLogger(OrderController.class);
    @Autowired
    private OrderService orderService;

    @Autowired
    private OrderMapper orderMapper;

    @Autowired
    private AuthService authService;

    @Autowired
    private UserService userService;

    @Autowired
    private SellerInsightsService sellerInsightsService;

    @Autowired
    private ShopService shopService;

    @Autowired
    private com.orioncart.backend.service.DispatchService dispatchService;

    @PostMapping
    public ResponseEntity<?> createOrder() {
        return ResponseEntity.status(HttpStatus.GONE)
                .body(Map.of("message", "Direct order creation is disabled; use /api/payments/* checkout endpoints so pricing and stock are validated server-side."));
    }

    @GetMapping("/buyer/{buyerId}")
    public ResponseEntity<List<OrderDTO>> getOrdersByBuyer(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long buyerId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        if (!buyerId.equals(callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only view your own orders");
        }
        if (page != null) {
            int p = Math.max(0, page);
            int s = Math.min(100, Math.max(1, size == null ? 20 : size));
            var result = orderService.getOrdersByBuyer(buyerId, org.springframework.data.domain.PageRequest.of(p, s));
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(result.getTotalElements()))
                    .header("X-Total-Pages", String.valueOf(result.getTotalPages()))
                    .body(result.getContent().stream().map(orderMapper::toDTO).toList());
        }
        List<Order> orders = orderService.getOrdersByBuyer(buyerId);
        return ResponseEntity.ok(orders.stream().map(orderMapper::toDTO).toList());
    }

    @GetMapping("/shop/{shopId}")
    public ResponseEntity<List<OrderDTO>> getOrdersByShop(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long shopId,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        shopService.verifyOwnership(shopId, callerId);
        if (page != null) {
            int p = Math.max(0, page);
            int s = Math.min(100, Math.max(1, size == null ? 20 : size));
            var result = orderService.getOrdersByShop(shopId, org.springframework.data.domain.PageRequest.of(p, s));
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(result.getTotalElements()))
                    .header("X-Total-Pages", String.valueOf(result.getTotalPages()))
                    .body(result.getContent().stream().map(orderMapper::toDTO).toList());
        }
        List<Order> orders = orderService.getOrdersByShop(shopId);
        return ResponseEntity.ok(orders.stream().map(orderMapper::toDTO).toList());
    }

    @PutMapping("/{id}/status")
    public OrderDTO updateStatus(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestParam Order.OrderStatus status) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        Order order = orderService.getOrderById(id);
        boolean isShopOwner = orderService.isShopOwnerForOrder(order, callerId);
        boolean isCustomerCancelling = status == Order.OrderStatus.CANCELLED
                && orderService.isOrderCustomer(order, callerId);
        if (!isShopOwner && !isCustomerCancelling) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to update this order status");
        }
        Order updated = orderService.updateStatus(id, status);
        return orderMapper.toDTO(updated);
    }

    @PostMapping("/{id}/cancel")
    public OrderDTO cancelOrder(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        Order cancelled = orderService.cancelOrderByBuyer(id, callerId);
        return orderMapper.toDTO(cancelled);
    }

    @PostMapping("/{id}/unavailable-offline")
    public OrderDTO markUnavailableOffline(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, Object> body) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        Long productId = body != null && body.get("productId") != null
                ? ((Number) body.get("productId")).longValue()
                : null;
        return orderMapper.toDTO(orderService.markItemUnavailableOffline(id, callerId, productId));
    }

    @PostMapping("/{id}/dispatch")
    public OrderDTO dispatchOrder(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        String courierPartner = body != null ? body.get("courierPartner") : null;
        String driverName = body != null ? body.get("driverName") : null;
        String driverPhone = body != null ? body.get("driverPhone") : null;
        return orderMapper.toDTO(dispatchService.dispatchOrder(id, callerId, courierPartner, driverName, driverPhone));
    }

    @GetMapping("/{id}/slip")
    public OrderSlipDTO getOrderSlip(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        Order order = orderService.getOrderById(id);
        if (!orderService.isOrderCustomer(order, callerId) && !orderService.isShopOwnerForOrder(order, callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to view this order slip");
        }
        return sellerInsightsService.getOrderSlip(id);
    }
}

