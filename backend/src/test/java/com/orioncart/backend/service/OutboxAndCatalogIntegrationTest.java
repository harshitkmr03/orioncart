package com.orioncart.backend.service;

import com.orioncart.backend.model.OutboxEvent;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.OutboxEventRepository;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:outboxcatalogtest;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.open-in-view=false",
        "spring.flyway.enabled=false",
        "outbox.relay.enabled=false",
        "outbox.relay.max-retries=2"
})
class OutboxAndCatalogIntegrationTest {

    @Autowired private OutboxService outboxService;
    @Autowired private OutboxEventRepository outboxEventRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ProductService productService;
    @Autowired private StoreHoldService storeHoldService;
    @Autowired private com.orioncart.backend.repository.UserRepository userRepository;
    @Autowired private PasswordResetService passwordResetService;
    @Autowired private com.orioncart.backend.controller.AuthController authController;
    @Autowired private MockMvc mockMvc;

    @Test
    void outboxPublishesSignedEventsAndMovesFailuresToDeadLetterAfterMaxRetries() {
        RestTemplate mockTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(mockTemplate).build();
        outboxService.setRestTemplate(mockTemplate);
        ReflectionTestUtils.setField(outboxService, "notificationServiceUrl", "http://localhost:7071");

        OutboxEvent successEvent = outboxService.enqueue("ORDER", "901", "order.placed", Map.of("totalAmount", 150.0));
        OutboxEvent failEvent = outboxService.enqueue("ORDER", "902", "order.dispatched", Map.of("awb", "AWB1"));

        server.expect(requestTo("http://localhost:7071/events"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Idempotency-Key", successEvent.getEventId()))
                .andRespond(withSuccess("{\"status\":\"accepted\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://localhost:7071/events"))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY));
        server.expect(requestTo("http://localhost:7071/events"))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY));

        OutboxEvent published = outboxService.dispatchSingle(successEvent);
        assertEquals(OutboxEvent.OutboxStatus.PUBLISHED, published.getStatus());
        assertNotNull(published.getPublishedAt());

        OutboxEvent firstFail = outboxService.dispatchSingle(failEvent);
        assertEquals(OutboxEvent.OutboxStatus.PENDING, firstFail.getStatus());
        assertEquals(1, firstFail.getRetryCount());

        OutboxEvent deadLetter = outboxService.dispatchSingle(firstFail);
        assertEquals(OutboxEvent.OutboxStatus.DEAD_LETTER, deadLetter.getStatus());
        assertEquals(2, deadLetter.getRetryCount());
        assertTrue(outboxEventRepository.countByStatus(OutboxEvent.OutboxStatus.DEAD_LETTER) >= 1);

        server.verify();
    }

    @Test
    void catalogSupportsServerSideFilteringCategoriesAndInStockAlternatives() throws Exception {
        Shop shop = new Shop();
        shop.setName("Test Dairy Hub");
        shop.setCategory("Dairy");
        shop = shopRepository.saveAndFlush(shop);

        Product outOfStock = new Product();
        outOfStock.setName("OutOfStock Almond Milk");
        outOfStock.setCategory("Dairy");
        outOfStock.setPrice(180.0);
        outOfStock.setStockQuantity(0);
        outOfStock.setShop(shop);
        outOfStock = productRepository.saveAndFlush(outOfStock);

        Product inStockAlt = new Product();
        inStockAlt.setName("Fresh Oat Milk 1L");
        inStockAlt.setCategory("Dairy");
        inStockAlt.setPrice(190.0);
        inStockAlt.setStockQuantity(12);
        inStockAlt.setShop(shop);
        inStockAlt = productRepository.saveAndFlush(inStockAlt);

        mockMvc.perform(get("/api/products")
                        .param("category", "Dairy")
                        .param("inStock", "true")
                        .param("q", "Oat")
                        .param("page", "0")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Total-Count"))
                .andExpect(jsonPath("$[0].name").value("Fresh Oat Milk 1L"));

        mockMvc.perform(get("/api/products/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());

        mockMvc.perform(get("/api/products/" + outOfStock.getId() + "/alternatives").param("limit", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(inStockAlt.getId()));
    }

    @Test
    void buyerAndDriverOrderEndpointsSerializeItemsWithoutLazyInitException(
            @Autowired com.orioncart.backend.repository.UserRepository userRepository,
            @Autowired OrderService orderService,
            @Autowired DispatchService dispatchService,
            @Autowired AuthService authService) throws Exception {
        String suffix = java.util.UUID.randomUUID().toString().substring(0, 6);
        com.orioncart.backend.model.User seller = new com.orioncart.backend.model.User();
        seller.setName("Seller");
        seller.setEmail("seller-" + suffix + "@lazy.test");
        seller.setPassword("hashed");
        seller.setRole(com.orioncart.backend.model.User.Role.SHOPKEEPER);
        seller = userRepository.saveAndFlush(seller);

        com.orioncart.backend.model.User buyer = new com.orioncart.backend.model.User();
        buyer.setName("Buyer");
        buyer.setEmail("buyer-" + suffix + "@lazy.test");
        buyer.setPassword("hashed");
        buyer.setRole(com.orioncart.backend.model.User.Role.CUSTOMER);
        buyer = userRepository.saveAndFlush(buyer);

        com.orioncart.backend.model.User driver = new com.orioncart.backend.model.User();
        driver.setName("Driver");
        driver.setEmail("driver-" + suffix + "@lazy.test");
        driver.setPassword("hashed");
        driver.setRole(com.orioncart.backend.model.User.Role.DRIVER);
        driver = userRepository.saveAndFlush(driver);

        Shop shop = new Shop();
        shop.setName("Lazy Test Store " + suffix);
        shop.setCategory("Grocery");
        shop.setOwner(seller);
        shop = shopRepository.saveAndFlush(shop);

        Product product = new Product();
        product.setName("Lazy Test Milk");
        product.setCategory("Grocery");
        product.setPrice(55.0);
        product.setStockQuantity(10);
        product.setShop(shop);
        product = productRepository.saveAndFlush(product);

        com.orioncart.backend.model.Order order = new com.orioncart.backend.model.Order();
        order.setCustomer(buyer);
        order.setFulfillmentType(com.orioncart.backend.model.Order.DeliveryMethod.AGENT);
        order.setDeliveryAddress("10 MG Road");
        order.setSubtotalAmount(110.0);
        order.setTotalAmount(110.0);
        com.orioncart.backend.model.OrderItem item = new com.orioncart.backend.model.OrderItem();
        item.setProduct(product);
        item.setQuantity(2);
        order.setItems(java.util.List.of(item));
        order = orderService.createOrder(order);
        dispatchService.dispatchOrder(order.getId(), seller.getId(), "orion", "Rider", "9000000000");

        String buyerToken = authService.createTokenForUser(buyer.getId());
        String driverToken = authService.createTokenForUser(driver.getId());

        mockMvc.perform(get("/api/orders/buyer/" + buyer.getId())
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].items").isArray())
                .andExpect(jsonPath("$[0].items[0].productName").value("Lazy Test Milk"));

        mockMvc.perform(get("/api/driver/orders")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].items").isArray())
                .andExpect(jsonPath("$[0].items[0].productName").value("Lazy Test Milk"));
    }

    @Test
    void demoShowcaseAccountsRejectPasswordResetWhenDemoSeedEnabled() {
        ReflectionTestUtils.setField(passwordResetService, "demoSeedEnabled", true);
        try {
            org.springframework.web.server.ResponseStatusException ex = assertThrows(
                    org.springframework.web.server.ResponseStatusException.class,
                    () -> passwordResetService.sendResetOtp("buyer")
            );
            assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
        } finally {
            ReflectionTestUtils.setField(passwordResetService, "demoSeedEnabled", false);
        }
    }

    @Test
    void demoLoginIdempotentWalkInSaleOfflineReserveAndStoreHoldWorkEndToEnd() {
        var seller = new com.orioncart.backend.model.User();
        seller.setEmail("seller-hold-test@local");
        seller.setName("Hold Seller");
        seller.setPassword("secret");
        seller.setRole(com.orioncart.backend.model.User.Role.SHOPKEEPER);
        seller = userRepository.saveAndFlush(seller);

        var buyer = new com.orioncart.backend.model.User();
        buyer.setEmail("buyer");
        buyer.setName("Demo Buyer");
        buyer.setPassword("secret");
        buyer.setRole(com.orioncart.backend.model.User.Role.CUSTOMER);
        buyer = userRepository.saveAndFlush(buyer);

        Shop shop = new Shop();
        shop.setName("Reserve Test Store");
        shop.setCategory("Grocery");
        shop.setOwner(seller);
        shop = shopRepository.saveAndFlush(shop);

        Product product = new Product();
        product.setName("Shelf Sync Milk");
        product.setPrice(60.0);
        product.setStockQuantity(10);
        product.setOfflineReserve(2);
        product.setShop(shop);
        product = productRepository.saveAndFlush(product);

        assertEquals(8, product.getOnlineAvailableStock());

        // Offline walk-in delta is idempotent by eventId
        Product afterWalkIn = productService.adjustStockDelta(product.getId(), -3, "pos-evt-99", "WALK_IN_SALE");
        assertEquals(7, afterWalkIn.getStockQuantity());
        assertEquals(5, afterWalkIn.getOnlineAvailableStock());
        Product duplicateWalkIn = productService.adjustStockDelta(product.getId(), -3, "pos-evt-99", "WALK_IN_SALE");
        assertEquals(7, duplicateWalkIn.getStockQuantity());

        // 15-min Store Hold confirmation reserves 1 unit and informs buyer
        Map<String, Object> createdHold = storeHoldService.requestHold(buyer.getId(), product.getId(), 1, "Check shelf");
        assertEquals("PENDING_CHECK", createdHold.get("status"));
        Long holdId = ((Number) createdHold.get("id")).longValue();
        Map<String, Object> confirmedHold = storeHoldService.confirmHold(holdId, seller.getId());
        assertEquals("CONFIRMED", confirmedHold.get("status"));
        assertNotNull(confirmedHold.get("expiresAt"));

        // Demo-login issues real JWT when demoSeedEnabled=true
        ReflectionTestUtils.setField(authController, "demoSeedEnabled", true);
        try {
            var resp = authController.demoLogin(Map.of("role", "buyer"));
            assertEquals(HttpStatus.OK, resp.getStatusCode());
            assertNotNull(resp.getBody());
            assertNotNull(resp.getBody().getToken());
        } finally {
            ReflectionTestUtils.setField(authController, "demoSeedEnabled", false);
        }
    }
}
