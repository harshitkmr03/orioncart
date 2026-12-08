package com.orioncart.backend.service;

import com.orioncart.backend.event.RealtimePushEvent;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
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
    private ApplicationEventPublisher eventPublisher;

    @Autowired(required = false)
    private OutboxService outboxService;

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

        // Sort items deterministically by productId before acquiring row-level locks to prevent deadlocks
        List<OrderItem> sortedItems = new ArrayList<>(order.getItems());
        for (OrderItem item : sortedItems) {
            if (item.getProduct() == null || item.getProduct().getId() == null) {
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Each order item must reference a valid product id");
            }
        }
        sortedItems.sort(Comparator.comparing(item -> item.getProduct().getId()));

        for (OrderItem item : sortedItems) {
            Long productId = item.getProduct().getId();
            Product product = productRepository.findByIdForUpdate(productId)
                    .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Product not found: " + productId));

            if (product.getOnlineAvailableStock() < item.getQuantity()) {
                throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Insufficient online stock for product id: " + productId);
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
        if (outboxService != null) {
            outboxService.enqueue("ORDER", String.valueOf(saved.getId()), "order.placed", java.util.Map.of(
                    "orderId", saved.getId(),
                    "customerId", saved.getCustomer() != null && saved.getCustomer().getId() != null ? saved.getCustomer().getId() : 0L,
                    "customerEmail", saved.getCustomer() != null && saved.getCustomer().getEmail() != null ? saved.getCustomer().getEmail() : "",
                    "totalAmount", saved.getTotalAmount(),
                    "fulfillmentType", saved.getFulfillmentType() != null ? saved.getFulfillmentType().name() : "AGENT"
            ));
        }
        if (saved.getCustomer() != null && saved.getCustomer().getId() != null) {
            cartService.clearCart(saved.getCustomer().getId());
        }
        initializeOrderItems(List.of(saved));
        return saved;
    }

    public void initializeOrderItems(List<Order> orders) {
        if (orders == null) return;
        for (Order order : orders) {
            if (order != null && order.getItems() != null) {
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
    }

    @Transactional(readOnly = true)
    public List<Order> getOrdersByBuyer(Long buyerId) {
        List<Order> orders = orderRepository.findByCustomer_IdOrderByCreatedAtDesc(buyerId);
        initializeOrderItems(orders);
        return orders;
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<Order> getOrdersByBuyer(Long buyerId, org.springframework.data.domain.Pageable pageable) {
        var page = orderRepository.findByCustomer_IdOrderByCreatedAtDesc(buyerId, pageable);
        initializeOrderItems(page.getContent());
        return page;
    }

    @Transactional(readOnly = true)
    public List<Order> getOrdersByShop(Long shopId) {
        List<Order> orders = orderRepository.findByShopIdOrderByCreatedAtDesc(shopId);
        initializeOrderItems(orders);
        return orders;
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<Order> getOrdersByShop(Long shopId, org.springframework.data.domain.Pageable pageable) {
        var page = orderRepository.findByShopIdOrderByCreatedAtDesc(shopId, pageable);
        initializeOrderItems(page.getContent());
        return page;
    }

    @Transactional(readOnly = true)
    public Order getOrderById(Long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
        initializeOrderItems(List.of(order));
        return order;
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
        if (outboxService != null) {
            outboxService.enqueue("ORDER", String.valueOf(saved.getId()), "order.status_updated", java.util.Map.of(
                    "orderId", saved.getId(),
                    "previousStatus", previousStatus != null ? previousStatus.name() : "",
                    "status", saved.getStatus() != null ? saved.getStatus().name() : "PENDING",
                    "customerId", saved.getCustomer() != null && saved.getCustomer().getId() != null ? saved.getCustomer().getId() : 0L
            ));
        }
        if (eventPublisher != null && saved.getCustomer() != null) {
            eventPublisher.publishEvent(new RealtimePushEvent(saved.getCustomer().getId(), "order_status", java.util.Map.of(
                    "orderId", saved.getId(),
                    "status", saved.getStatus() != null ? saved.getStatus().name() : "PENDING",
                    "paymentStatus", saved.getPaymentStatus() != null ? saved.getPaymentStatus() : ""
            )));
        }
        log.info("Order {} status updated to {}", saved.getId(), saved.getStatus());
        initializeOrderItems(List.of(saved));
        return saved;
    }

    /**
     * Marks an order's item(s) out of stock offline on the physical shelf: zeros online stock so buyers
     * stop seeing it, cancels and refunds the order, and dispatches buyer notification + outbox event.
     */
    public Order markItemUnavailableOffline(Long orderId, Long sellerUserId, Long productId) {
        Order order = getOrderById(orderId);
        if (!isShopOwnerForOrder(order, sellerUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own a shop in this order");
        }
        Order.OrderStatus current = order.getStatus();
        if (current == Order.OrderStatus.DELIVERED || current == Order.OrderStatus.COMPLETED || current == Order.OrderStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot mark order unavailable offline in status " + current);
        }

        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() == null || item.getProduct().getId() == null) continue;
                Long pid = item.getProduct().getId();
                boolean targetMatch = productId == null || pid.equals(productId);
                productRepository.findByIdForUpdate(pid).ifPresent(prod -> {
                    if (targetMatch) {
                        prod.setStockQuantity(0);
                        prod.setOfflineReserve(0);
                    } else if (item.getQuantity() > 0) {
                        prod.setStockQuantity(prod.getStockQuantity() + item.getQuantity());
                    }
                    prod.setLastStockUpdateAt(LocalDateTime.now());
                    productRepository.save(prod);
                });
            }
        }

        Order.OrderStatus previousStatus = order.getStatus();
        order.setStatus(Order.OrderStatus.CANCELLED);
        String existingNote = order.getNote() != null && !order.getNote().isBlank() ? order.getNote() + " | " : "";
        order.setNote(existingNote + "Cancelled by store: item sold out offline");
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

        Order saved = orderRepository.save(order);
        if (saved.getCustomer() != null && saved.getCustomer().getId() != null) {
            if (saved.getLoyaltyPointsRedeemed() != null && saved.getLoyaltyPointsRedeemed() > 0) {
                loyaltyService.refundRedeemedPoints(saved.getCustomer().getId(), saved.getId());
            }
            notificationService.createNotification(
                    saved.getCustomer().getId(),
                    NotificationService.TYPE_ORDER_STATUS,
                    "Order #" + saved.getId() + " cancelled — sold out in store",
                    "An item sold out offline before packing. Your payment has been refunded and similar in-stock options are ready.",
                    "/products"
            );
        }
        if (outboxService != null) {
            outboxService.enqueue("ORDER", String.valueOf(saved.getId()), "order.status_updated", java.util.Map.of(
                    "orderId", saved.getId(),
                    "previousStatus", previousStatus != null ? previousStatus.name() : "",
                    "status", "CANCELLED",
                    "reason", "UNAVAILABLE_OFFLINE",
                    "customerId", saved.getCustomer() != null && saved.getCustomer().getId() != null ? saved.getCustomer().getId() : 0L
            ));
        }
        initializeOrderItems(List.of(saved));
        return saved;
    }

    private void restoreStockForCancelledOrder(Order order) {
        if (order.getItems() == null || order.getItems().isEmpty()) {
            return;
        }
        List<OrderItem> sorted = order.getItems().stream()
                .filter(item -> item.getProduct() != null && item.getProduct().getId() != null && item.getQuantity() > 0)
                .sorted(Comparator.comparing(item -> item.getProduct().getId()))
                .toList();
        for (OrderItem item : sorted) {
            productRepository.findByIdForUpdate(item.getProduct().getId()).ifPresent(product -> {
                product.setStockQuantity(product.getStockQuantity() + item.getQuantity());
                product.setLastStockUpdateAt(LocalDateTime.now());
                productRepository.save(product);
            });
        }
    }
}
