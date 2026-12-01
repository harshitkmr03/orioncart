package com.orioncart.backend.controller;

import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.Payment;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.PaymentRepository;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.OrderService;
import com.orioncart.backend.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:ownershippaymentdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false"
})
class SecurityOwnershipAndPaymentIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private AuthService authService;
    @Autowired private PaymentService paymentService;
    @Autowired private OrderService orderService;

    private User buyer;
    private User otherBuyer;
    private User seller;
    private User otherSeller;
    private Shop sellerShop;
    private Product product;
    private String buyerToken;
    private String otherBuyerToken;
    private String sellerToken;
    private String otherSellerToken;

    @BeforeEach
    void setUp() {
        String id = UUID.randomUUID().toString().substring(0, 8);

        buyer = saveUser("buyer-" + id + "@test.invalid", User.Role.CUSTOMER);
        otherBuyer = saveUser("other-buyer-" + id + "@test.invalid", User.Role.CUSTOMER);
        seller = saveUser("seller-" + id + "@test.invalid", User.Role.SHOPKEEPER);
        otherSeller = saveUser("other-seller-" + id + "@test.invalid", User.Role.SHOPKEEPER);

        buyerToken = authService.createTokenForUser(buyer.getId());
        otherBuyerToken = authService.createTokenForUser(otherBuyer.getId());
        sellerToken = authService.createTokenForUser(seller.getId());
        otherSellerToken = authService.createTokenForUser(otherSeller.getId());

        sellerShop = new Shop();
        sellerShop.setName("Owner Grocery");
        sellerShop.setCategory("Grocery");
        sellerShop.setLatitude(22.7196);
        sellerShop.setLongitude(75.8577);
        sellerShop.setOwner(seller);
        sellerShop = shopRepository.saveAndFlush(sellerShop);

        product = new Product();
        product.setName("Basmati Rice 1kg");
        product.setPrice(120.0);
        product.setStockQuantity(10);
        product.setShop(sellerShop);
        product = productRepository.saveAndFlush(product);
    }

    @Test
    void bearerTokenWorksAcrossControllersAndOwnershipIsEnforced() throws Exception {
        // Bearer works on notifications, disputes, and seller analytics
        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/disputes")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/shops/{shopId}/analytics/overview", sellerShop.getId())
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk());

        // Different shopkeeper cannot modify seller's shop, product, or view shop orders/analytics
        mockMvc.perform(put("/api/shops/{id}", sellerShop.getId())
                        .header("Authorization", "Bearer " + otherSellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Hijacked\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/products/{id}/stock?quantity=99", product.getId())
                        .header("Authorization", "Bearer " + otherSellerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/orders/shop/{shopId}", sellerShop.getId())
                        .header("Authorization", "Bearer " + otherSellerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/shops/{shopId}/analytics/overview", sellerShop.getId())
                        .header("Authorization", "Bearer " + otherSellerToken))
                .andExpect(status().isForbidden());

        // Different buyer cannot view another buyer's orders
        mockMvc.perform(get("/api/orders/buyer/{buyerId}", buyer.getId())
                        .header("Authorization", "Bearer " + otherBuyerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void cardPaymentPersistsPaymentAndBuyerCancelRestoresStockOnce() throws Exception {
        // Invalid Luhn fails with 400
        String badCardBody = paymentBody(product.getId(), "4242424242424241");
        mockMvc.perform(post("/api/payments/charge")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(badCardBody))
                .andExpect(status().isBadRequest());

        // Valid Luhn card ending in 0002 triggers 402 decline without deducting stock
        String declinedCardBody = paymentBody(product.getId(), "4000000000000002");
        mockMvc.perform(post("/api/payments/charge")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(declinedCardBody))
                .andExpect(status().isPaymentRequired());
        assertEquals(10, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());

        // Valid Luhn card succeeds, persists Payment + Order, and deducts stock
        String validCardBody = paymentBody(product.getId(), "4242424242424242");
        mockMvc.perform(post("/api/payments/charge")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validCardBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("CARD"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"))
                .andExpect(jsonPath("$.status").value("PENDING"));

        assertEquals(7, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());

        Order createdOrder = orderService.getOrdersByShop(sellerShop.getId()).getFirst();
        Payment payment = paymentRepository.findFirstByOrderIdOrderByCreatedAtDesc(createdOrder.getId()).orElseThrow();
        assertEquals("SUCCEEDED", payment.getStatus());

        // Buyer cannot mark order COMPLETED
        mockMvc.perform(put("/api/orders/{id}/status?status=COMPLETED", createdOrder.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());

        // Buyer cancels via self-cancel endpoint -> stock restored + payment refunded
        mockMvc.perform(post("/api/orders/{id}/cancel", createdOrder.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));

        assertEquals(10, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());

        // Calling cancel status a second time must remain idempotent and NOT double-restore stock
        orderService.updateStatus(createdOrder.getId(), Order.OrderStatus.CANCELLED);
        assertEquals(10, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());
    }

    @Test
    void paymentWebhookVerifiesSignatureAndIsIdempotent() throws Exception {
        String upiBody = "{\"upiId\":\"buyer@okaxis\",\"transactionId\":\"TXN-TEST-1\",\"order\":" + orderJson(product.getId()) + "}";
        mockMvc.perform(post("/api/payments/upi")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(upiBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentMethod").value("UPI"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        Order order = orderRepository.findByCustomer_IdOrderByCreatedAtDesc(buyer.getId()).getFirst();
        assertEquals(7, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());

        String signedString = "payment.failed:TXN-TEST-1:" + order.getId();
        String validSig = paymentService.computeHmacSignature(signedString);
        String webhookPayload = "{\"event\":\"payment.failed\",\"providerPaymentId\":\"TXN-TEST-1\",\"orderId\":" + order.getId() + "}";

        // Bad signature rejected
        mockMvc.perform(post("/api/payments/webhook")
                        .header("Idempotency-Key", "evt-1")
                        .header("X-Webhook-Signature", "bad-signature")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isUnauthorized());

        // Valid signature cancels order and restores stock
        mockMvc.perform(post("/api/payments/webhook")
                        .header("Idempotency-Key", "evt-1")
                        .header("X-Webhook-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("processed"))
                .andExpect(jsonPath("$.paymentStatus").value("FAILED"));

        assertEquals(10, productRepository.findById(product.getId()).orElseThrow().getStockQuantity());

        // Replay with same Idempotency-Key returns already_processed
        mockMvc.perform(post("/api/payments/webhook")
                        .header("Idempotency-Key", "evt-1")
                        .header("X-Webhook-Signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("already_processed"));
    }

    private User saveUser(String email, User.Role role) {
        User u = new User();
        u.setEmail(email);
        u.setName(email);
        u.setPassword("hashedpass");
        u.setRole(role);
        return userRepository.saveAndFlush(u);
    }

    private String paymentBody(Long productId, String cardNumber) {
        return "{\"cardNumber\":\"" + cardNumber + "\",\"expiryMonth\":12,\"expiryYear\":2030,\"cvv\":\"123\",\"order\":" + orderJson(productId) + "}";
    }

    private String orderJson(Long productId) {
        return "{\"items\":[{\"product\":{\"id\":" + productId + "},\"quantity\":3}],\"fulfillmentType\":\"PICKUP\",\"scheduledSlot\":\"10:00 AM - 12:00 PM\",\"totalAmount\":360}";
    }
}
