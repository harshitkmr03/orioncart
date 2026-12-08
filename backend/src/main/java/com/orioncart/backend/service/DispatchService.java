package com.orioncart.backend.service;

import com.orioncart.backend.event.RealtimePushEvent;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
@Transactional
public class DispatchService {

    @Autowired private OrderRepository orderRepository;
    @Autowired private OrderService orderService;
    @Autowired private ShopRepository shopRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private NotificationService notificationService;
    @Autowired(required = false) private ApplicationEventPublisher eventPublisher;
    @Autowired(required = false) private OutboxService outboxService;

    public Order dispatchOrder(Long orderId, Long sellerId, String courierPartner, String driverName, String driverPhone) {
        Order order = orderService.getOrderById(orderId);
        if (!orderService.isShopOwnerForOrder(order, sellerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own a shop on this order");
        }
        if (order.getStatus() == Order.OrderStatus.CANCELLED || order.getStatus() == Order.OrderStatus.COMPLETED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot dispatch an order in status " + order.getStatus());
        }

        if (order.getAwbNumber() == null || order.getAwbNumber().isBlank()) {
            order.setAwbNumber("ORION-AWB-" + order.getId() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        }
        order.setTrackingUrl("/account?track=" + order.getId());
        if (courierPartner != null && !courierPartner.isBlank()) {
            order.setDeliveryPartner(courierPartner.trim());
        } else if (order.getDeliveryPartner() == null || order.getDeliveryPartner().isBlank()) {
            order.setDeliveryPartner("shiprocket_hyperlocal");
        }
        order.setDriverName(driverName != null && !driverName.isBlank() ? driverName.trim() : "Assigned Partner Rider");
        order.setDriverPhone(driverPhone != null && !driverPhone.isBlank() ? driverPhone.trim() : "+91-90000-00000");
        order.setDispatchedAt(LocalDateTime.now());

        if (order.getDriverLatitude() == null || order.getDriverLongitude() == null) {
            Shop shop = resolveFirstShop(order);
            if (shop != null && shop.getLatitude() != null && shop.getLongitude() != null) {
                order.setDriverLatitude(shop.getLatitude());
                order.setDriverLongitude(shop.getLongitude());
            }
        }

        Order.OrderStatus previousStatus = order.getStatus();
        Order.OrderStatus nextStatus = order.getFulfillmentType() == Order.DeliveryMethod.PICKUP
                ? Order.OrderStatus.READY
                : Order.OrderStatus.OUT_FOR_DELIVERY;
        order.setStatus(nextStatus);
        Order saved = orderRepository.save(order);

        notificationService.notifyOrderStatusChanged(saved, previousStatus);
        if (outboxService != null) {
            outboxService.enqueue("ORDER", String.valueOf(saved.getId()), "order.dispatched", Map.of(
                    "orderId", saved.getId(),
                    "awbNumber", saved.getAwbNumber() != null ? saved.getAwbNumber() : "",
                    "driverName", saved.getDriverName() != null ? saved.getDriverName() : "",
                    "status", saved.getStatus() != null ? saved.getStatus().name() : "OUT_FOR_DELIVERY"
            ));
        }
        emitOrderRealtime(saved, "order_dispatched");
        orderService.initializeOrderItems(List.of(saved));
        return saved;
    }

    @Transactional(readOnly = true)
    public List<Order> getDriverQueue(Long driverId) {
        List<Order> orders = orderRepository.findDriverQueueOrders(
                List.of(Order.OrderStatus.CONFIRMED, Order.OrderStatus.READY, Order.OrderStatus.OUT_FOR_DELIVERY),
                driverId
        );
        for (Order order : orders) {
            if (order.getItems() != null) {
                order.getItems().forEach(item -> {
                    if (item.getProduct() != null) {
                        item.getProduct().getName();
                        if (item.getProduct().getShop() != null) {
                            item.getProduct().getShop().getName();
                        }
                    }
                });
            }
        }
        return orders;
    }

    public Order claimOrder(Long orderId, Long driverId) {
        Order order = orderService.getOrderById(orderId);
        if (order.getFulfillmentType() == Order.DeliveryMethod.PICKUP) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pickup orders do not require a delivery driver");
        }
        if (order.getDriverId() != null && !order.getDriverId().equals(driverId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Order is already claimed by another driver");
        }
        User driver = userRepository.findById(driverId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Driver not found"));

        order.setDriverId(driver.getId());
        order.setDriverName(driver.getName() != null && !driver.getName().isBlank() ? driver.getName() : driver.getEmail());
        if (order.getDriverPhone() == null || order.getDriverPhone().isBlank()) {
            order.setDriverPhone("+91-98765-43210");
        }
        if (order.getAwbNumber() == null || order.getAwbNumber().isBlank()) {
            order.setAwbNumber("ORION-AWB-" + order.getId() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        }
        order.setTrackingUrl("/account?track=" + order.getId());
        if (order.getDispatchedAt() == null) {
            order.setDispatchedAt(LocalDateTime.now());
        }
        if (order.getDriverLatitude() == null || order.getDriverLongitude() == null) {
            Shop shop = resolveFirstShop(order);
            if (shop != null && shop.getLatitude() != null && shop.getLongitude() != null) {
                order.setDriverLatitude(shop.getLatitude());
                order.setDriverLongitude(shop.getLongitude());
            } else if (order.getDeliveryLatitude() != null && order.getDeliveryLongitude() != null) {
                order.setDriverLatitude(order.getDeliveryLatitude() - 0.01);
                order.setDriverLongitude(order.getDeliveryLongitude() - 0.01);
            }
        }

        Order.OrderStatus prev = order.getStatus();
        order.setStatus(Order.OrderStatus.OUT_FOR_DELIVERY);
        Order saved = orderRepository.save(order);
        notificationService.notifyOrderStatusChanged(saved, prev);
        emitOrderRealtime(saved, "driver_location");
        orderService.initializeOrderItems(List.of(saved));
        return saved;
    }

    public Order updateDriverLocation(Long orderId, Long driverId, Double lat, Double lon, boolean stepTowardDestination) {
        Order order = orderService.getOrderById(orderId);
        verifyAssignedDriverOrAdmin(order, driverId);
        if (stepTowardDestination && order.getDeliveryLatitude() != null && order.getDeliveryLongitude() != null) {
            double curLat = order.getDriverLatitude() != null ? order.getDriverLatitude() : (order.getDeliveryLatitude() - 0.012);
            double curLon = order.getDriverLongitude() != null ? order.getDriverLongitude() : (order.getDeliveryLongitude() - 0.012);
            order.setDriverLatitude(roundCoord(curLat + (order.getDeliveryLatitude() - curLat) * 0.4));
            order.setDriverLongitude(roundCoord(curLon + (order.getDeliveryLongitude() - curLon) * 0.4));
        } else if (lat != null && lon != null) {
            order.setDriverLatitude(lat);
            order.setDriverLongitude(lon);
        } else {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coordinates or step flag required");
        }

        if (order.getDriverId() == null && driverId != null) {
            order.setDriverId(driverId);
        }
        if (order.getStatus() == Order.OrderStatus.CONFIRMED || order.getStatus() == Order.OrderStatus.READY) {
            order.setStatus(Order.OrderStatus.OUT_FOR_DELIVERY);
        }
        Order saved = orderRepository.save(order);
        emitOrderRealtime(saved, "driver_location");
        orderService.initializeOrderItems(List.of(saved));
        return saved;
    }

    public Order markDelivered(Long orderId, Long driverId) {
        Order order = orderService.getOrderById(orderId);
        verifyAssignedDriverOrAdmin(order, driverId);
        if (order.getDeliveryLatitude() != null && order.getDeliveryLongitude() != null) {
            order.setDriverLatitude(order.getDeliveryLatitude());
            order.setDriverLongitude(order.getDeliveryLongitude());
        }
        if ("COD".equalsIgnoreCase(order.getPaymentMethod()) && !"PAID".equalsIgnoreCase(order.getPaymentStatus())) {
            order.setPaymentStatus("PAID");
            paymentRepository.findFirstByOrderIdOrderByCreatedAtDesc(order.getId()).ifPresent(payment -> {
                payment.setStatus("SUCCEEDED");
                payment.setUpdatedAt(OffsetDateTime.now());
                paymentRepository.save(payment);
            });
        }
        Order saved = orderService.updateStatus(orderId, Order.OrderStatus.DELIVERED);
        emitOrderRealtime(saved, "driver_location");
        orderService.initializeOrderItems(List.of(saved));
        return saved;
    }

    private void verifyAssignedDriverOrAdmin(Order order, Long callerId) {
        if (order.getDriverId() == null || order.getDriverId().equals(callerId)) {
            return;
        }
        boolean isAdmin = callerId != null && userRepository.findById(callerId)
                .map(u -> u.getRole() == User.Role.ADMIN)
                .orElse(false);
        if (!isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Order is assigned to another driver");
        }
    }

    private Shop resolveFirstShop(Order order) {
        if (order.getItems() == null) return null;
        return order.getItems().stream()
                .map(OrderItem::getShopId)
                .filter(Objects::nonNull)
                .findFirst()
                .flatMap(shopRepository::findById)
                .orElse(null);
    }

    private void emitOrderRealtime(Order order, String eventName) {
        if (eventPublisher == null || order.getCustomer() == null) {
            return;
        }
        eventPublisher.publishEvent(new RealtimePushEvent(order.getCustomer().getId(), eventName, Map.of(
                "orderId", order.getId(),
                "status", order.getStatus() != null ? order.getStatus().name() : "PENDING",
                "awbNumber", order.getAwbNumber() != null ? order.getAwbNumber() : "",
                "driverName", order.getDriverName() != null ? order.getDriverName() : "",
                "driverLatitude", order.getDriverLatitude() != null ? order.getDriverLatitude() : 0.0,
                "driverLongitude", order.getDriverLongitude() != null ? order.getDriverLongitude() : 0.0
        )));
    }

    private double roundCoord(double value) {
        return Math.round(value * 1_000_000.0) / 1_000_000.0;
    }
}
