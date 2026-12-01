package com.orioncart.backend.service;

import com.orioncart.backend.dto.PaymentWebhookRequest;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Payment;
import com.orioncart.backend.model.PaymentWebhook;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.PaymentWebhookRepository;
import com.orioncart.backend.repository.ProductRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;


@Service
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    @Autowired
    private OrderService orderService;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private DeliveryService deliveryService;

    @Autowired
    private CouponService couponService;

    @Autowired
    private LoyaltyService loyaltyService;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentWebhookRepository paymentWebhookRepository;

    @Value("${payment.webhook.secret:orioncart-dev-webhook-secret}")
    private String webhookSecret;

    @Value("${razorpay.key.id:rzp_test_orioncart}")
    private String razorpayKeyId;

    @Value("${razorpay.key.secret:orioncart-razorpay-sandbox-secret}")
    private String razorpayKeySecret;

    @Value("${razorpay.sandbox:true}")
    private boolean razorpaySandbox;

    @Transactional
    public Order processPaymentAndCreateOrder(Order order) {
        return processPaymentAndCreateOrder(order, "CARD", null);
    }

    /**
     * Validate pricing & stock authoritatively, create the order, and persist a Payment record.
     */
    @Transactional
    public Order processPaymentAndCreateOrder(Order order, String paymentMethod, String providerReference) {
        String normalizedMethod = (paymentMethod == null || paymentMethod.isBlank())
                ? "CARD"
                : paymentMethod.trim().toUpperCase();
        log.info("Processing {} payment and validating order (initial amount={})", normalizedMethod, order.getTotalAmount());

        double computedSubtotal = 0.0;
        if (order.getItems() == null || order.getItems().isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one item");
        }

        for (OrderItem item : order.getItems()) {
            if (item.getQuantity() <= 0) {
                throw new IllegalArgumentException("Invalid quantity for product");
            }
            Long productId = item.getProduct() != null ? item.getProduct().getId() : null;
            if (productId == null) {
                throw new IllegalArgumentException("Missing product id for an order item");
            }

            Optional<Product> maybe = productRepository.findById(productId);
            if (maybe.isEmpty()) {
                throw new IllegalArgumentException("Product with id " + productId + " not found");
            }
            Product prod = maybe.get();

            if (prod.getStockQuantity() < item.getQuantity()) {
                throw new IllegalArgumentException("Insufficient stock for product " + prod.getId());
            }

            // Use authoritative product price and shop id
            item.setProduct(prod);
            item.setPrice(prod.getPrice());
            if (prod.getShop() != null) {
                item.setShopId(prod.getShop().getId());
            }

            computedSubtotal += prod.getPrice() * item.getQuantity();
        }

        computedSubtotal = roundCurrency(computedSubtotal);

        Set<com.orioncart.backend.model.Shop> orderShops = order.getItems().stream()
                .map(OrderItem::getProduct)
                .map(Product::getShop)
                .collect(Collectors.toSet());
        Set<Long> shopIds = orderShops.stream()
                .filter(java.util.Objects::nonNull)
                .map(com.orioncart.backend.model.Shop::getId)
                .collect(Collectors.toSet());

        double couponDiscount = 0.0;
        if (order.getCouponCode() != null && !order.getCouponCode().isBlank()) {
            couponDiscount = couponService.calculateDiscount(order.getCouponCode(), computedSubtotal, shopIds);
        }

        double loyaltyDiscount = 0.0;
        if (order.getCustomer() != null && order.getCustomer().getId() != null) {
            loyaltyDiscount = loyaltyService.previewRedeemedDiscount(
                    order.getCustomer().getId(),
                    order.getLoyaltyPointsRedeemed(),
                    Math.max(0, computedSubtotal - couponDiscount)
            );
        }

        double totalDiscount = Math.min(roundCurrency(couponDiscount + loyaltyDiscount), computedSubtotal);
        double discountedSubtotal = roundCurrency(Math.max(0, computedSubtotal - totalDiscount));

        DeliveryService.PricingBreakdown pricing = deliveryService.calculateOrderPricing(order, orderShops);
        double taxAmount = roundCurrency(discountedSubtotal * 0.05);
        double deliveryCharge = pricing.deliveryCharge() == null ? 0.0 : pricing.deliveryCharge();
        double grandTotal = roundCurrency(discountedSubtotal + taxAmount + deliveryCharge);

        order.setSubtotalAmount(computedSubtotal);
        order.setTaxAmount(taxAmount);
        order.setDeliveryCharge(deliveryCharge);
        order.setDiscountAmount(totalDiscount);
        order.setDeliveryPartner(pricing.partner());
        order.setTotalAmount(grandTotal);
        order.setPaymentMethod(normalizedMethod);
        boolean isCod = "COD".equals(normalizedMethod);
        order.setPaymentStatus(isCod ? "PENDING" : "PAID");

        // Persist order and order items
        Order created = orderService.createOrder(order);
        if (created.getCustomer() != null && created.getCustomer().getId() != null) {
            loyaltyService.consumeRedeemedPoints(created.getCustomer().getId(), created.getLoyaltyPointsRedeemed(), created.getId(), Math.max(0, computedSubtotal - couponDiscount));
        }
        couponService.markCouponUsed(created.getCouponCode());

        Payment payment = new Payment();
        payment.setOrderId(created.getId());
        payment.setAmountCents(Math.round(grandTotal * 100));
        payment.setCurrency("INR");
        payment.setStatus(isCod ? "PENDING" : "SUCCEEDED");
        String resolvedProviderId = (providerReference != null && !providerReference.isBlank())
                ? providerReference.trim()
                : "pay_" + normalizedMethod.toLowerCase() + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        payment.setProviderPaymentId(resolvedProviderId);
        payment.setCreatedAt(OffsetDateTime.now());
        payment.setUpdatedAt(OffsetDateTime.now());
        paymentRepository.save(payment);

        log.info("Order {} persisted with {} payment {} (status={})", created.getId(), normalizedMethod, resolvedProviderId, payment.getStatus());
        return created;
    }

    @Transactional
    public List<Order> processSplitCheckout(Order baseOrder, String paymentMethod, String providerReference) {
        if (baseOrder == null || baseOrder.getItems() == null || baseOrder.getItems().isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one item");
        }
        String normalizedMethod = (paymentMethod == null || paymentMethod.isBlank())
                ? "CARD"
                : paymentMethod.trim().toUpperCase();

        Map<Long, List<OrderItem>> itemsByShop = new LinkedHashMap<>();
        for (OrderItem item : baseOrder.getItems()) {
            if (item.getQuantity() <= 0 || item.getProduct() == null || item.getProduct().getId() == null) {
                throw new IllegalArgumentException("Each order item must specify a valid product id and positive quantity");
            }
            Product prod = productRepository.findById(item.getProduct().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.getProduct().getId()));
            if (prod.getShop() == null || prod.getShop().getId() == null) {
                throw new IllegalArgumentException("Product " + prod.getId() + " is not linked to a shop");
            }
            OrderItem copy = new OrderItem();
            copy.setProduct(prod);
            copy.setQuantity(item.getQuantity());
            copy.setPrice(prod.getPrice());
            copy.setShopId(prod.getShop().getId());
            itemsByShop.computeIfAbsent(prod.getShop().getId(), ignored -> new ArrayList<>()).add(copy);
        }

        if (itemsByShop.size() <= 1) {
            return List.of(processPaymentAndCreateOrder(baseOrder, normalizedMethod, providerReference));
        }

        int totalLoyaltyRequested = baseOrder.getLoyaltyPointsRedeemed() == null ? 0 : Math.max(0, baseOrder.getLoyaltyPointsRedeemed());
        double combinedSubtotal = itemsByShop.values().stream()
                .flatMap(List::stream)
                .mapToDouble(it -> it.getPrice() * it.getQuantity())
                .sum();

        List<Order> createdOrders = new ArrayList<>();
        int remainingLoyalty = totalLoyaltyRequested;
        int index = 0;
        int totalShops = itemsByShop.size();

        for (Map.Entry<Long, List<OrderItem>> entry : itemsByShop.entrySet()) {
            index++;
            List<OrderItem> shopItems = entry.getValue();
            double shopSubtotal = shopItems.stream().mapToDouble(it -> it.getPrice() * it.getQuantity()).sum();
            int shopLoyalty = 0;
            if (remainingLoyalty > 0 && combinedSubtotal > 0) {
                if (index == totalShops) {
                    shopLoyalty = remainingLoyalty;
                } else {
                    shopLoyalty = (int) Math.floor(totalLoyaltyRequested * (shopSubtotal / combinedSubtotal));
                    shopLoyalty = (shopLoyalty / 100) * 100;
                    shopLoyalty = Math.min(shopLoyalty, remainingLoyalty);
                }
                remainingLoyalty -= shopLoyalty;
            }

            Order subOrder = new Order();
            subOrder.setCustomer(baseOrder.getCustomer());
            subOrder.setItems(shopItems);
            subOrder.setFulfillmentType(baseOrder.getFulfillmentType() != null
                    ? baseOrder.getFulfillmentType()
                    : Order.DeliveryMethod.PICKUP);
            subOrder.setDeliveryAddress(baseOrder.getDeliveryAddress());
            subOrder.setDeliveryLatitude(baseOrder.getDeliveryLatitude());
            subOrder.setDeliveryLongitude(baseOrder.getDeliveryLongitude());
            subOrder.setScheduleTime(baseOrder.getScheduleTime());
            subOrder.setScheduledSlot(baseOrder.getScheduledSlot());
            subOrder.setContactName(baseOrder.getContactName());
            subOrder.setContactPhone(baseOrder.getContactPhone());
            subOrder.setNote((baseOrder.getNote() != null ? baseOrder.getNote() + " | " : "") + "Split shop order");
            subOrder.setLoyaltyPointsRedeemed(shopLoyalty);

            if (baseOrder.getCouponCode() != null && !baseOrder.getCouponCode().isBlank()) {
                try {
                    couponService.validateCoupon(baseOrder.getCouponCode(), shopSubtotal, Set.of(entry.getKey()));
                    subOrder.setCouponCode(baseOrder.getCouponCode());
                } catch (Exception ignored) {
                    // Coupon not applicable to this specific shop slice
                }
            }

            String subProviderRef = providerReference != null && !providerReference.isBlank()
                    ? providerReference.trim() + "-S" + entry.getKey()
                    : null;
            createdOrders.add(processPaymentAndCreateOrder(subOrder, normalizedMethod, subProviderRef));
        }

        return createdOrders;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> createRazorpayOrder(Order order, Long customerId) {
        if (order == null || order.getItems() == null || order.getItems().isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one item");
        }
        double subtotal = 0.0;
        Set<com.orioncart.backend.model.Shop> orderShops = new java.util.HashSet<>();
        for (OrderItem item : order.getItems()) {
            if (item.getQuantity() <= 0 || item.getProduct() == null || item.getProduct().getId() == null) {
                throw new IllegalArgumentException("Invalid order item");
            }
            Product prod = productRepository.findById(item.getProduct().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Product not found: " + item.getProduct().getId()));
            if (prod.getStockQuantity() < item.getQuantity()) {
                throw new IllegalArgumentException("Insufficient stock for product " + prod.getId());
            }
            if (prod.getShop() != null) {
                orderShops.add(prod.getShop());
            }
            subtotal += prod.getPrice() * item.getQuantity();
        }
        subtotal = roundCurrency(subtotal);
        Set<Long> shopIds = orderShops.stream().map(com.orioncart.backend.model.Shop::getId).collect(Collectors.toSet());
        double couponDiscount = (order.getCouponCode() != null && !order.getCouponCode().isBlank())
                ? couponService.calculateDiscount(order.getCouponCode(), subtotal, shopIds)
                : 0.0;
        double loyaltyDiscount = customerId != null
                ? loyaltyService.previewRedeemedDiscount(customerId, order.getLoyaltyPointsRedeemed(), Math.max(0, subtotal - couponDiscount))
                : 0.0;
        double discountedSubtotal = roundCurrency(Math.max(0, subtotal - Math.min(subtotal, couponDiscount + loyaltyDiscount)));
        double tax = roundCurrency(discountedSubtotal * 0.05);
        double deliveryCharge = orderShops.size() <= 1
                ? Optional.ofNullable(deliveryService.calculateOrderPricing(order, orderShops).deliveryCharge()).orElse(0)
                : (order.getFulfillmentType() == Order.DeliveryMethod.PICKUP ? 0.0 : 15.0 * orderShops.size());
        double grandTotal = roundCurrency(discountedSubtotal + tax + deliveryCharge);
        long amountPaise = Math.round(grandTotal * 100);
        String rzpOrderId = "order_rcpt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);

        return Map.of(
                "keyId", razorpayKeyId,
                "razorpayOrderId", rzpOrderId,
                "amountPaise", amountPaise,
                "amountRupees", grandTotal,
                "currency", "INR",
                "sandboxMode", razorpaySandbox
        );
    }

    public Map<String, String> authorizeSandboxRazorpayPayment(String razorpayOrderId) {
        if (!razorpaySandbox) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sandbox authorization disabled in live mode");
        }
        if (razorpayOrderId == null || razorpayOrderId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "razorpayOrderId is required");
        }
        String paymentId = "pay_rzp_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        String signature = computeRazorpaySignature(razorpayOrderId.trim(), paymentId);
        return Map.of(
                "razorpayOrderId", razorpayOrderId.trim(),
                "razorpayPaymentId", paymentId,
                "razorpaySignature", signature
        );
    }

    public String computeRazorpaySignature(String razorpayOrderId, String razorpayPaymentId) {
        return computeHmacWithSecret(razorpayOrderId + "|" + razorpayPaymentId, razorpayKeySecret);
    }

    public boolean verifyRazorpaySignature(String razorpayOrderId, String razorpayPaymentId, String signature) {
        if (razorpayOrderId == null || razorpayPaymentId == null || signature == null || signature.isBlank()) {
            return false;
        }
        String expected = computeRazorpaySignature(razorpayOrderId.trim(), razorpayPaymentId.trim());
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    @Transactional
    public Map<String, Object> processWebhook(String idempotencyKeyHeader, String signature, PaymentWebhookRequest request) {
        if (request == null || request.getEvent() == null || request.getEvent().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Webhook event is required");
        }
        String key = (idempotencyKeyHeader != null && !idempotencyKeyHeader.isBlank())
                ? idempotencyKeyHeader.trim()
                : request.getIdempotencyKey();
        if (key == null || key.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency key is required");
        }

        String signedPayload = request.getEvent() + ":" +
                (request.getProviderPaymentId() != null ? request.getProviderPaymentId() : "") + ":" +
                (request.getOrderId() != null ? request.getOrderId() : "");
        if (!verifyHmacSignature(signedPayload, signature)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid webhook signature");
        }

        Optional<PaymentWebhook> existing = paymentWebhookRepository.findByIdempotencyKey(key);
        if (existing.isPresent() && Boolean.TRUE.equals(existing.get().getProcessed())) {
            return Map.of("status", "already_processed", "idempotencyKey", key);
        }

        Payment payment = findPaymentForWebhook(request);
        Order order = orderService.getOrderById(payment.getOrderId());
        String event = request.getEvent().trim().toLowerCase();

        switch (event) {
            case "payment.captured" -> {
                payment.setStatus("SUCCEEDED");
                order.setPaymentStatus("PAID");
            }
            case "payment.failed" -> {
                payment.setStatus("FAILED");
                order.setPaymentStatus("FAILED");
                if (order.getStatus() == Order.OrderStatus.PENDING || order.getStatus() == Order.OrderStatus.CONFIRMED) {
                    orderService.updateStatus(order.getId(), Order.OrderStatus.CANCELLED);
                }
            }
            case "refund.processed" -> {
                payment.setStatus("REFUNDED");
                order.setPaymentStatus("REFUNDED");
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported webhook event: " + request.getEvent());
        }

        payment.setUpdatedAt(OffsetDateTime.now());
        paymentRepository.save(payment);

        PaymentWebhook webhook = existing.orElseGet(PaymentWebhook::new);
        webhook.setIdempotencyKey(key);
        webhook.setPaymentId(payment.getId());
        webhook.setProcessed(true);
        if (webhook.getCreatedAt() == null) {
            webhook.setCreatedAt(OffsetDateTime.now());
        }
        webhook.setProcessedAt(OffsetDateTime.now());
        paymentWebhookRepository.save(webhook);

        return Map.of(
                "status", "processed",
                "idempotencyKey", key,
                "orderId", order.getId(),
                "paymentStatus", payment.getStatus()
        );
    }

    public String computeHmacSignature(String payload) {
        return computeHmacWithSecret(payload, webhookSecret);
    }

    private String computeHmacWithSecret(String payload, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to compute HMAC signature", ex);
        }
    }

    private boolean verifyHmacSignature(String payload, String signature) {
        if (signature == null || signature.isBlank()) {
            return false;
        }
        String expected = computeHmacSignature(payload);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    private Payment findPaymentForWebhook(PaymentWebhookRequest request) {
        if (request.getProviderPaymentId() != null && !request.getProviderPaymentId().isBlank()) {
            return paymentRepository.findByProviderPaymentId(request.getProviderPaymentId().trim())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found"));
        }
        if (request.getOrderId() != null) {
            return paymentRepository.findFirstByOrderIdOrderByCreatedAtDesc(request.getOrderId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found for order"));
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "providerPaymentId or orderId is required");
    }

    private double roundCurrency(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

