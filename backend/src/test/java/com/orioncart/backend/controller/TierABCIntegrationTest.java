package com.orioncart.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.orioncart.backend.model.Coupon;
import com.orioncart.backend.model.Dispute;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.CouponRepository;
import com.orioncart.backend.repository.DisputeRepository;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.notNullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:tierabcdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false"
})
class TierABCIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private DisputeRepository disputeRepository;
    @Autowired private CouponRepository couponRepository;
    @Autowired private AuthService authService;
    @Autowired private PaymentService paymentService;

    private User buyer;
    private User seller;
    private User otherSeller;
    private User admin;
    private User driver;

    private String buyerToken;
    private String sellerToken;
    private String adminToken;
    private String driverToken;

    private Shop shop1;
    private Shop shop2;
    private Product prod1;
    private Product prod2;
    private Product outOfStockProd;

    @BeforeEach
    void setUp() {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        buyer = saveUser("buyer-" + uid + "@test.invalid", User.Role.CUSTOMER);
        seller = saveUser("seller-" + uid + "@test.invalid", User.Role.SHOPKEEPER);
        otherSeller = saveUser("seller2-" + uid + "@test.invalid", User.Role.SHOPKEEPER);
        admin = saveUser("admin-" + uid + "@test.invalid", User.Role.ADMIN);
        driver = saveUser("driver-" + uid + "@test.invalid", User.Role.DRIVER);

        buyerToken = authService.createTokenForUser(buyer.getId());
        sellerToken = authService.createTokenForUser(seller.getId());
        adminToken = authService.createTokenForUser(admin.getId());
        driverToken = authService.createTokenForUser(driver.getId());

        shop1 = new Shop();
        shop1.setName("Fresh Indore Mart");
        shop1.setCategory("Grocery");
        shop1.setLatitude(22.7196);
        shop1.setLongitude(75.8577);
        shop1.setOwner(seller);
        shop1 = shopRepository.saveAndFlush(shop1);

        shop2 = new Shop();
        shop2.setName("Bake House Bakery");
        shop2.setCategory("Bakery");
        shop2.setLatitude(22.7250);
        shop2.setLongitude(75.8620);
        shop2.setOwner(otherSeller);
        shop2 = shopRepository.saveAndFlush(shop2);

        prod1 = saveProduct(shop1, "Organic Mangoes", "Fruits", 120.0, 150.0, "1 kg", 25, "SKU-MNG-" + uid);
        prod2 = saveProduct(shop2, "Sourdough Loaf", "Bakery", 90.0, 110.0, "400 g", 15, "SKU-BRD-" + uid);
        outOfStockProd = saveProduct(shop1, "Almond Milk", "Dairy", 180.0, 220.0, "1 L", 0, "SKU-ALM-" + uid);
    }

    @Test
    void savedAddressCrudSwitchesDefaultCleanly() throws Exception {
        String firstBody = """
                {
                  "label": "Home",
                  "fullName": "Aarav Sharma",
                  "phone": "9876543210",
                  "addressLine": "42 MG Road",
                  "city": "Indore",
                  "state": "MP",
                  "zipCode": "452001",
                  "latitude": 22.72,
                  "longitude": 75.86,
                  "isDefault": true
                }
                """;
        MvcResult firstRes = mockMvc.perform(post("/api/addresses")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(firstBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isDefault").value(true))
                .andReturn();

        long firstId = objectMapper.readTree(firstRes.getResponse().getContentAsString()).get("id").asLong();

        String secondBody = """
                {
                  "label": "Work",
                  "fullName": "Aarav Sharma",
                  "phone": "9876543210",
                  "addressLine": "Vijay Nagar Square",
                  "city": "Indore",
                  "state": "MP",
                  "zipCode": "452010",
                  "isDefault": false
                }
                """;
        MvcResult secondRes = mockMvc.perform(post("/api/addresses")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(secondBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isDefault").value(false))
                .andReturn();

        long secondId = objectMapper.readTree(secondRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(put("/api/addresses/" + secondId + "/default")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDefault").value(true));

        mockMvc.perform(get("/api/addresses")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        mockMvc.perform(delete("/api/addresses/" + firstId)
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void splitCheckoutCreatesSeparateOrdersPerShopAndAllowsRazorpaySandboxVerify() throws Exception {
        String splitPayload = """
                {
                  "paymentMethod": "COD",
                  "order": {
                    "contactName": "Aarav",
                    "contactPhone": "9876543210",
                    "deliveryAddress": "42 MG Road, Indore",
                    "deliveryLatitude": 22.7300,
                    "deliveryLongitude": 75.8700,
                    "fulfillmentType": "AGENT",
                    "items": [
                      { "product": { "id": %d }, "quantity": 2 },
                      { "product": { "id": %d }, "quantity": 1 }
                    ]
                  }
                }
                """.formatted(prod1.getId(), prod2.getId());

        mockMvc.perform(post("/api/payments/split-checkout")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(splitPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.splitCount").value(2))
                .andExpect(jsonPath("$.orders.length()").value(2))
                .andExpect(jsonPath("$.primaryOrderId", notNullValue()));

        String rzpCreatePayload = """
                {
                  "order": {
                    "contactName": "Aarav",
                    "contactPhone": "9876543210",
                    "deliveryAddress": "42 MG Road, Indore",
                    "fulfillmentType": "PICKUP",
                    "items": [
                      { "product": { "id": %d }, "quantity": 1 }
                    ]
                  }
                }
                """.formatted(prod1.getId());

        MvcResult rzpOrderRes = mockMvc.perform(post("/api/payments/razorpay/create-order")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(rzpCreatePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.razorpayOrderId", notNullValue()))
                .andExpect(jsonPath("$.sandboxMode").value(true))
                .andReturn();

        String rzpOrderId = objectMapper.readTree(rzpOrderRes.getResponse().getContentAsString())
                .get("razorpayOrderId").asText();

        MvcResult authRes = mockMvc.perform(post("/api/payments/razorpay/sandbox-authorize")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"razorpayOrderId\":\"" + rzpOrderId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.razorpaySignature", notNullValue()))
                .andReturn();

        JsonNode authNode = objectMapper.readTree(authRes.getResponse().getContentAsString());
        String verifyPayload = """
                {
                  "razorpayOrderId": "%s",
                  "razorpayPaymentId": "%s",
                  "razorpaySignature": "%s",
                  "order": {
                    "contactName": "Aarav",
                    "contactPhone": "9876543210",
                    "deliveryAddress": "42 MG Road, Indore",
                    "fulfillmentType": "PICKUP",
                    "items": [
                      { "product": { "id": %d }, "quantity": 1 }
                    ]
                  }
                }
                """.formatted(
                rzpOrderId,
                authNode.get("razorpayPaymentId").asText(),
                authNode.get("razorpaySignature").asText(),
                prod1.getId()
        );

        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(verifyPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", notNullValue()))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));
    }

    @Test
    void sellerDisputeCouponAnalyticsAndAdminGovernanceWorkEndToEnd() throws Exception {
        Order order = createSampleOrder(shop1, prod1, 2);
        Dispute dispute = new Dispute();
        dispute.setOrder(order);
        dispute.setCustomer(buyer);
        dispute.setShop(shop1);
        dispute.setReason("DAMAGED_ITEM");
        dispute.setDescription("Mangoes bruised during transit");
        dispute.setStatus("OPEN");
        dispute = disputeRepository.saveAndFlush(dispute);

        mockMvc.perform(get("/api/disputes/shop/" + shop1.getId())
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        mockMvc.perform(put("/api/disputes/" + dispute.getId() + "/respond")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"response\":\"Issuing full refund\",\"resolve\":true,\"issueRefund\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"))
                .andExpect(jsonPath("$.refundIssued").value(true));

        String couponPayload = """
                {
                  "code": "FRESH15",
                  "discountType": "PERCENTAGE",
                  "discountValue": 15,
                  "minOrderValue": 100,
                  "maxUses": 25
                }
                """;
        MvcResult couponRes = mockMvc.perform(post("/api/coupons/shop/" + shop1.getId())
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(couponPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("FRESH15"))
                .andReturn();

        long couponId = objectMapper.readTree(couponRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(put("/api/coupons/" + couponId + "/toggle")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(get("/api/shops/" + shop1.getId() + "/analytics/trends?days=7")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.days").value(7))
                .andExpect(jsonPath("$.totalOrders", greaterThanOrEqualTo(1)));

        mockMvc.perform(get("/api/shops/" + shop1.getId() + "/analytics/restock-suggestions")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].productId", hasItem(outOfStockProd.getId().intValue())));

        mockMvc.perform(get("/api/admin/overview")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalShops", greaterThanOrEqualTo(2)));

        mockMvc.perform(put("/api/admin/shops/" + shop1.getId() + "/verify?verified=false")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(false));
    }

    @Test
    void dispatchDriverLocationAndDeliveryLifecycleUpdatesOrder() throws Exception {
        Order order = createSampleOrder(shop1, prod1, 1);

        mockMvc.perform(post("/api/orders/" + order.getId() + "/dispatch")
                        .header("Authorization", "Bearer " + sellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"courierPartner\":\"Orion Express\",\"driverName\":\"Rohan Fleet\",\"driverPhone\":\"9988776655\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OUT_FOR_DELIVERY"))
                .andExpect(jsonPath("$.awbNumber", notNullValue()));

        mockMvc.perform(get("/api/driver/orders")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItem(order.getId().intValue())));

        mockMvc.perform(post("/api/driver/orders/" + order.getId() + "/claim")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.driverId").value(driver.getId()));

        mockMvc.perform(put("/api/driver/orders/" + order.getId() + "/location")
                        .header("Authorization", "Bearer " + driverToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lat\":22.7240,\"lon\":75.8605}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.driverLatitude").value(22.7240));

        mockMvc.perform(post("/api/driver/orders/" + order.getId() + "/deliver")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELIVERED"));
    }

    @Test
    void notifyMeFuzzySearchAndRecommendationsWork() throws Exception {
        mockMvc.perform(post("/api/products/" + outOfStockProd.getId() + "/notify-me")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribed").value(true));

        mockMvc.perform(get("/api/products/" + outOfStockProd.getId() + "/notify-me")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subscribed").value(true));

        // Restock triggers notification and clears subscription
        mockMvc.perform(put("/api/products/" + outOfStockProd.getId() + "/stock")
                        .param("quantity", "12")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stockQuantity").value(12));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].type", hasItem("STOCK_RESTOCKED")));

        // Fuzzy query with typo ("Mangos" -> "Organic Mangoes" on nearby products, "Grocries" -> "Grocery" on shops)
        mockMvc.perform(get("/api/products/search")
                        .param("lat", "22.72")
                        .param("lon", "75.86")
                        .param("radiusKm", "10")
                        .param("q", "Mangos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].productId", hasItem(prod1.getId().intValue())));

        mockMvc.perform(get("/api/discovery")
                        .param("lat", "22.72")
                        .param("lon", "75.86")
                        .param("radiusKm", "10")
                        .param("q", "Grocry"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItem(shop1.getId().intValue())));

        mockMvc.perform(get("/api/products/" + prod1.getId() + "/recommendations"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/discovery/recommendations")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk());
    }

    private Order createSampleOrder(Shop shop, Product product, int qty) {
        Order order = new Order();
        order.setCustomer(buyer);
        order.setContactName("Aarav");
        order.setContactPhone("9876543210");
        order.setDeliveryAddress("42 MG Road");
        order.setDeliveryLatitude(22.7300);
        order.setDeliveryLongitude(75.8700);
        order.setFulfillmentType(Order.DeliveryMethod.AGENT);

        OrderItem item = new OrderItem();
        item.setProduct(product);
        item.setQuantity(qty);
        order.setItems(new java.util.ArrayList<>(List.of(item)));

        return paymentService.processPaymentAndCreateOrder(order, "COD", null);
    }

    private User saveUser(String email, User.Role role) {
        User u = new User();
        u.setName(role.name());
        u.setEmail(email);
        u.setPassword("secret");
        u.setRole(role);
        u.setPhoneVerified(true);
        return userRepository.saveAndFlush(u);
    }

    private Product saveProduct(Shop shop, String name, String category, double price, double mrp,
                                String unitLabel, int stock, String sku) {
        Product p = new Product();
        p.setShop(shop);
        p.setName(name);
        p.setDescription(name);
        p.setCategory(category);
        p.setPrice(price);
        p.setMrp(mrp);
        p.setUnitLabel(unitLabel);
        p.setStockQuantity(stock);
        p.setLowStockThreshold(5);
        p.setSku(sku);
        return productRepository.saveAndFlush(p);
    }
}
