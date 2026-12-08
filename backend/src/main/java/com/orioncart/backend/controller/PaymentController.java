package com.orioncart.backend.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.orioncart.backend.dto.CodPaymentRequest;
import com.orioncart.backend.dto.OrderDTO;
import com.orioncart.backend.dto.PaymentRequest;
import com.orioncart.backend.dto.PaymentWebhookRequest;
import com.orioncart.backend.dto.RazorpayVerifyRequest;
import com.orioncart.backend.dto.SplitCheckoutRequest;
import com.orioncart.backend.dto.UpiPaymentRequest;
import com.orioncart.backend.mapper.OrderMapper;
import com.orioncart.backend.model.CheckoutIdempotency;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.CheckoutIdempotencyRepository;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.PaymentService;
import com.orioncart.backend.service.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);
    private static final Pattern UPI_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$");

    @Autowired
    private AuthService authService;

    @Autowired
    private UserService userService;

    @Autowired
    private PaymentService paymentService;

    @Autowired
    private OrderMapper orderMapper;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CheckoutIdempotencyRepository checkoutIdempotencyRepository;

    @PostMapping("/charge")
    public ResponseEntity<?> charge(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                    @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                    @RequestBody PaymentRequest req) {
        if (req == null || req.getOrder() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing order payload"));
        }

        String card = req.getCardNumber() != null ? req.getCardNumber().replaceAll("\\s+", "") : "";
        if (!card.matches("\\d{13,19}") || !isValidLuhn(card)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid card number"));
        }

        if (card.endsWith("0002")) {
            return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                    .body(Map.of("message", "Card declined by issuing bank"));
        }

        String cvv = req.getCvv() == null ? "" : req.getCvv();
        if (!cvv.matches("\\d{3,4}")) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid CVV"));
        }

        Integer m = req.getExpiryMonth();
        Integer y = req.getExpiryYear();
        if (m == null || y == null || m < 1 || m > 12) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid expiry date"));
        }

        YearMonth now = YearMonth.now();
        YearMonth expiry = YearMonth.of(y, m);
        if (expiry.isBefore(now)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Card expired"));
        }

        return executeIdempotentCheckout(token, idempotencyKey, "charge", user -> {
            Order order = req.getOrder();
            order.setCustomer(user);
            Order created = paymentService.processPaymentAndCreateOrder(order, "CARD", null);
            return orderMapper.toDTO(created);
        });
    }

    @PostMapping("/upi")
    public ResponseEntity<?> chargeUpi(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                       @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                       @RequestBody UpiPaymentRequest req) {
        if (req == null || req.getOrder() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing order payload"));
        }

        String upi = req.getUpiId() == null ? "" : req.getUpiId().trim();
        if (!UPI_PATTERN.matcher(upi).matches()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid UPI id"));
        }

        if (upi.toLowerCase().startsWith("fail@")) {
            return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                    .body(Map.of("message", "UPI payment authorization declined"));
        }

        return executeIdempotentCheckout(token, idempotencyKey, "upi", user -> {
            Order order = req.getOrder();
            order.setCustomer(user);
            Order created = paymentService.processPaymentAndCreateOrder(order, "UPI", req.getTransactionId());
            return orderMapper.toDTO(created);
        });
    }

    @PostMapping("/cod")
    public ResponseEntity<?> codOrder(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                      @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                      @RequestBody CodPaymentRequest req) {
        if (req == null || req.getOrder() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing order payload"));
        }

        return executeIdempotentCheckout(token, idempotencyKey, "cod", user -> {
            Order order = req.getOrder();
            order.setCustomer(user);
            Order created = paymentService.processPaymentAndCreateOrder(order, "COD", null);
            return orderMapper.toDTO(created);
        });
    }

    @PostMapping("/split-checkout")
    public ResponseEntity<?> splitCheckout(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                           @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                           @RequestBody SplitCheckoutRequest req) {
        if (req == null || req.getOrder() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing order payload"));
        }
        String method = req.getPaymentMethod() == null ? "COD" : req.getPaymentMethod().trim().toUpperCase();
        if ("CARD".equals(method)) {
            String card = req.getCardNumber() != null ? req.getCardNumber().replaceAll("\\s+", "") : "";
            if (!card.matches("\\d{13,19}") || !isValidLuhn(card)) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid card number"));
            }
            if (card.endsWith("0002")) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("message", "Card declined by issuing bank"));
            }
            String cvv = req.getCvv() == null ? "" : req.getCvv();
            if (!cvv.matches("\\d{3,4}") || req.getExpiryMonth() == null || req.getExpiryYear() == null
                    || YearMonth.of(req.getExpiryYear(), req.getExpiryMonth()).isBefore(YearMonth.now())) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid or expired card details"));
            }
        } else if ("UPI".equals(method)) {
            String upi = req.getUpiId() == null ? "" : req.getUpiId().trim();
            if (!UPI_PATTERN.matcher(upi).matches()) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid UPI id"));
            }
            if (upi.toLowerCase().startsWith("fail@")) {
                return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED)
                        .body(Map.of("message", "UPI payment authorization declined"));
            }
        }

        return executeIdempotentCheckout(token, idempotencyKey, "split-checkout", user -> {
            Order baseOrder = req.getOrder();
            baseOrder.setCustomer(user);
            List<Order> created = paymentService.processSplitCheckout(baseOrder, method, req.getTransactionId());
            List<OrderDTO> dtos = created.stream().map(orderMapper::toDTO).toList();
            double combinedTotal = dtos.stream().mapToDouble(OrderDTO::getTotalAmount).sum();
            return Map.of(
                    "orders", dtos,
                    "primaryOrderId", dtos.getFirst().getId(),
                    "splitCount", dtos.size(),
                    "totalAmount", Math.round(combinedTotal * 100.0) / 100.0
            );
        });
    }

    @PostMapping("/razorpay/create-order")
    public ResponseEntity<?> createRazorpayOrder(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                                 @RequestBody Map<String, Object> payload) {
        return authService.getUserIdForToken(token)
                .<ResponseEntity<?>>map(userId -> {
                    Order order = objectMapper.convertValue(
                            payload != null && payload.containsKey("order") ? payload.get("order") : payload,
                            Order.class
                    );
                    return ResponseEntity.ok(paymentService.createRazorpayOrder(order, userId));
                })
                .orElseGet(() -> ResponseEntity.status(401).body(Map.of("message", "Authentication required")));
    }

    @PostMapping("/razorpay/sandbox-authorize")
    public ResponseEntity<?> authorizeSandboxRazorpay(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                                      @RequestBody Map<String, String> payload) {
        if (authService.getUserIdForToken(token).isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("message", "Authentication required"));
        }
        String rzpOrderId = payload != null ? payload.get("razorpayOrderId") : null;
        return ResponseEntity.ok(paymentService.authorizeSandboxRazorpayPayment(rzpOrderId));
    }

    @PostMapping("/razorpay/verify")
    public ResponseEntity<?> verifyRazorpayPayment(@RequestHeader(value = "X-Auth-Token", required = false) String token,
                                                   @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                   @RequestBody RazorpayVerifyRequest req) {
        if (req == null || req.getOrder() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing order payload"));
        }
        if (!paymentService.verifyRazorpaySignature(
                req.getRazorpayOrderId(), req.getRazorpayPaymentId(), req.getRazorpaySignature())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Invalid Razorpay payment signature"));
        }

        return executeIdempotentCheckout(token, idempotencyKey, "razorpay-verify", user -> {
            Order baseOrder = req.getOrder();
            baseOrder.setCustomer(user);
            List<Order> created = paymentService.processSplitCheckout(baseOrder, "RAZORPAY", req.getRazorpayPaymentId());
            List<OrderDTO> dtos = created.stream().map(orderMapper::toDTO).toList();
            if (dtos.size() == 1) {
                return dtos.getFirst();
            }
            double combinedTotal = dtos.stream().mapToDouble(OrderDTO::getTotalAmount).sum();
            return Map.of(
                    "orders", dtos,
                    "primaryOrderId", dtos.getFirst().getId(),
                    "splitCount", dtos.size(),
                    "totalAmount", Math.round(combinedTotal * 100.0) / 100.0
            );
        });
    }

    @PostMapping("/webhook")
    public ResponseEntity<?> handleWebhook(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestHeader(value = "X-Webhook-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String razorpaySignature,
            @RequestBody String rawBody) {
        return ResponseEntity.ok(paymentService.processRawWebhook(idempotencyKey, signature, razorpaySignature, rawBody));
    }

    private ResponseEntity<?> executeIdempotentCheckout(String token,
                                                        String idempotencyKey,
                                                        String endpoint,
                                                        Function<User, Object> action) {
        Optional<User> userOpt = authService.getUserIdForToken(token).flatMap(userService::findById);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Authentication required"));
        }
        User user = userOpt.get();
        String trimmedKey = (idempotencyKey != null && !idempotencyKey.isBlank()) ? idempotencyKey.trim() : null;
        if (trimmedKey != null) {
            Optional<CheckoutIdempotency> cached = checkoutIdempotencyRepository.findByUserIdAndIdempotencyKey(user.getId(), trimmedKey);
            if (cached.isPresent()) {
                try {
                    Object replayBody = objectMapper.readValue(cached.get().getResponseJson(), Object.class);
                    return ResponseEntity.ok().header("X-Idempotent-Replay", "true").body(replayBody);
                } catch (Exception ex) {
                    log.warn("Failed to deserialize cached idempotent response for key {}: {}", trimmedKey, ex.getMessage());
                }
            }
        }

        Object result = action.apply(user);
        if (trimmedKey != null) {
            try {
                CheckoutIdempotency record = new CheckoutIdempotency();
                record.setUserId(user.getId());
                record.setIdempotencyKey(trimmedKey);
                record.setEndpoint(endpoint);
                record.setResponseJson(objectMapper.writeValueAsString(result));
                checkoutIdempotencyRepository.save(record);
            } catch (Exception ex) {
                log.warn("Could not store checkout idempotency record for key {}: {}", trimmedKey, ex.getMessage());
            }
        }
        return ResponseEntity.ok(result);
    }

    private boolean isValidLuhn(String number) {
        int sum = 0;
        boolean alternate = false;
        for (int i = number.length() - 1; i >= 0; i--) {
            int n = Character.getNumericValue(number.charAt(i));
            if (alternate) {
                n *= 2;
                if (n > 9) {
                    n = (n % 10) + 1;
                }
            }
            sum += n;
            alternate = !alternate;
        }
        return sum % 10 == 0;
    }
}
