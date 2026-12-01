package com.orioncart.backend.service;

import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;

import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class OrderService {
    private static final Logger log = LoggerFactory.getLogger(OrderService.class);
    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private LoyaltyService loyaltyService;

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private CartService cartService;

    @Autowired(required = false)
    private RealtimeEventService realtimeEventService;

    @org.springframework.transaction.annotation.Transactional
    public Order createOrder(Order order) {
        order.setStatus(Order.OrderStatus.PENDING);
        order.setCreatedAt(java.time.LocalDateTime.now());
        if ((order.getContactName() == null || order.getContactName().isBlank()) && order.getCustomer() != null) {
            order.setContactName(order.getCustomer().getName());
        }

        if (order.getItems() == null || order.getItems().isEmpty()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Order must contain items");
        }

        // Reserve stock with row-level locks and compute item prices
        for (OrderItem item : order.getItems()) {
            if (item.getProduct() == null || item.getProduct().getId() == null) {
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Each order item must reference a valid product id");
            }

            Long productId = item.getProduct().getId();
            Product product = productRepository.findByIdForUpdate(productId)
                    .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Product not found: " + productId));

            if (product.getStockQuantity() < item.getQuantity()) {
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Insufficient stock for product id: " + productId);
            }

            int previousStock = product.getStockQuantity();
            product.setStockQuantity(product.getStockQuantity() - item.getQuantity());
            product.setLastStockUpdateAt(LocalDateTime.now());
            Product savedProduct = productRepository.save(product);
            notificationService.notifyLowStockIfNeeded(savedProduct, previousStock);

            item.setPrice(product.getPrice());
            item.setShopId(product.getShop() != null ? product.getShop().getId() : null);
            item.setOrder(order);
        }

        // Save order atomically (items are cascaded)
        Order saved = orderRepository.save(order);
        notificationService.notifyOrderPlaced(saved);
        if (saved.getCustomer() != null && saved.getCustomer().getId() != null) {
            cartService.clearCart(saved.getCustomer().getId());
        }
        return saved;
    }

    public List<Order> getOrdersByBuyer(Long buyerId) {
        return orderRepository.findByCustomer_IdOrderByCreatedAtDesc(buyerId);
    }

    public List<Order> getOrdersByShop(Long shopId) {
        return orderRepository.findByShopIdOrderByCreatedAtDesc(shopId);
    }

    public Order getOrderById(Long orderId) {
        return orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    }

    public boolean isOrderCustomer(Order order, Long userId) {
        return order != null && userId != null && order.getCustomer() != null
                && userId.equals(order.getCustomer().getId());
    }

    public boolean isShopOwnerForOrder(Order order, Long userId) {
        if (order == null || userId == null || order.getItems() == null) {
            return false;
        }
        return order.getItems().stream()
                .map(OrderItem::getShopId)
                .filter(Objects::nonNull)
                .distinct()
                .map(shopRepository::findById)
                .anyMatch(shopOpt -> shopOpt.isPresent()
                        && shopOpt.get().getOwner() != null
                        && userId.equals(shopOpt.get().getOwner().getId()));
    }

    public Order cancelOrderByBuyer(Long orderId, Long buyerId) {
        Order order = getOrderById(orderId);
        if (!isOrderCustomer(order, buyerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only cancel your own orders");
        }
        Order.OrderStatus current = order.getStatus();
        if (current == Order.OrderStatus.CANCELLED) {
            return order;
        }
        if (current != Order.OrderStatus.PENDING && current != Order.OrderStatus.CONFIRMED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Orders in status " + current + " can no longer be cancelled by the customer");
        }
        return updateStatus(orderId, Order.OrderStatus.CANCELLED);
    }

    public Order updateStatus(Long orderId, Order.OrderStatus status) {
        Order order = getOrderById(orderId);
        Order.OrderStatus previousStatus = order.getStatus();
        log.info("Updating order id {} status to {}", orderId, status);
        order.setStatus(status);

        boolean transitioningToCancelled = status == Order.OrderStatus.CANCELLED
                && previousStatus != Order.OrderStatus.CANCELLED;

        if (transitioningToCancelled) {
            restoreStockForCancelledOrder(order);
            if ("PAID".equalsIgnoreCase(order.getPaymentStatus())) {
                order.setPaymentStatus("REFUNDED");
            }
            if (paymentRepository != null) {
                paymentRepository.findFirstByOrderIdOrderByCreatedAtDesc(order.getId()).ifPresent(payment -> {
                    if ("SUCCEEDED".equalsIgnoreCase(payment.getStatus())) {
                        payment.setStatus("REFUNDED");
                        payment.setUpdatedAt(OffsetDateTime.now());
                        paymentRepository.save(payment);
                    }
                });
            }
        }

        Order saved = orderRepository.save(order);
        if (transitioningToCancelled
                && saved.getCustomer() != null && saved.getCustomer().getId() != null
                && saved.getLoyaltyPointsRedeemed() != null && saved.getLoyaltyPointsRedeemed() > 0) {
            loyaltyService.refundRedeemedPoints(saved.getCustomer().getId(), saved.getId());
        }
        if (status == Order.OrderStatus.COMPLETED && previousStatus != Order.OrderStatus.COMPLETED) {
            loyaltyService.awardForCompletedOrder(saved);
        }
        notificationService.notifyOrderStatusChanged(saved, previousStatus);
        if (realtimeEventService != null && saved.getCustomer() != null) {
            realtimeEventService.sendToUser(saved.getCustomer().getId(), "order_status", java.util.Map.of(
                    "orderId", saved.getId(),
                    "status", saved.getStatus() != null ? saved.getStatus().name() : "PENDING",
                    "paymentStatus", saved.getPaymentStatus() != null ? saved.getPaymentStatus() : ""
            ));
        }
        log.info("Order {} status updated to {}", saved.getId(), saved.getStatus());
        return saved;
    }

    private void restoreStockForCancelledOrder(Order order) {
        if (order.getItems() == null || order.getItems().isEmpty()) {
            return;
        }
        for (OrderItem item : order.getItems()) {
            if (item.getProduct() == null || item.getProduct().getId() == null || item.getQuantity() <= 0) {
                continue;
            }
            productRepository.findByIdForUpdate(item.getProduct().getId()).ifPresent(product -> {
                product.setStockQuantity(product.getStockQuantity() + item.getQuantity());
                product.setLastStockUpdateAt(LocalDateTime.now());
                productRepository.save(product);
            });
        }
    }
}
