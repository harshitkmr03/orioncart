package com.orioncart.backend.controller;

import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import com.orioncart.backend.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:concurrencytestdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false"
})
class ConcurrentCheckoutIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private AuthService authService;

    private Product productA;
    private Product productB;
    private final List<String> buyerTokens = new ArrayList<>();

    @BeforeEach
    void setUp() {
        buyerTokens.clear();
        String id = UUID.randomUUID().toString().substring(0, 8);

        User seller = new User();
        seller.setName("Seller");
        seller.setEmail("seller-" + id + "@concurrency.test");
        seller.setPassword("hashed");
        seller.setRole(User.Role.SHOPKEEPER);
        seller = userRepository.saveAndFlush(seller);

        Shop shop = new Shop();
        shop.setName("Concurrent Mart " + id);
        shop.setCategory("Grocery");
        shop.setLatitude(22.72);
        shop.setLongitude(75.86);
        shop.setOwner(seller);
        shop = shopRepository.saveAndFlush(shop);

        productA = new Product();
        productA.setName("Limited Rice " + id);
        productA.setCategory("Grocery");
        productA.setSku("SKU-A-" + id);
        productA.setPrice(100.0);
        productA.setStockQuantity(3);
        productA.setShop(shop);
        productA = productRepository.saveAndFlush(productA);

        productB = new Product();
        productB.setName("Limited Oil " + id);
        productB.setCategory("Grocery");
        productB.setSku("SKU-B-" + id);
        productB.setPrice(150.0);
        productB.setStockQuantity(3);
        productB.setShop(shop);
        productB = productRepository.saveAndFlush(productB);

        for (int i = 0; i < 10; i++) {
            User buyer = new User();
            buyer.setName("Buyer " + i);
            buyer.setEmail("buyer-" + i + "-" + id + "@concurrency.test");
            buyer.setPassword("hashed");
            buyer.setRole(User.Role.CUSTOMER);
            buyer = userRepository.saveAndFlush(buyer);
            buyerTokens.add(authService.createTokenForUser(buyer.getId()));
        }
    }

    @Test
    void concurrentCheckoutsWithReversedItemOrderNeverOversellOrDeadlock() throws Exception {
        int threads = buyerTokens.size();
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int idx = i;
            final String token = buyerTokens.get(i);
            Callable<Integer> task = () -> {
                startGate.await(5, TimeUnit.SECONDS);
                String firstItem = (idx % 2 == 0)
                        ? "{\"product\":{\"id\":" + productA.getId() + "},\"quantity\":1}"
                        : "{\"product\":{\"id\":" + productB.getId() + "},\"quantity\":1}";
                String secondItem = (idx % 2 == 0)
                        ? "{\"product\":{\"id\":" + productB.getId() + "},\"quantity\":1}"
                        : "{\"product\":{\"id\":" + productA.getId() + "},\"quantity\":1}";
                String payload = "{\"order\":{\"fulfillmentType\":\"PICKUP\",\"items\":[" + firstItem + "," + secondItem + "]}}";

                return mockMvc.perform(post("/api/payments/cod")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andReturn()
                        .getResponse()
                        .getStatus();
            };
            results.add(pool.submit(task));
        }

        startGate.countDown();
        int succeeded = 0;
        for (Future<Integer> future : results) {
            int status = future.get(20, TimeUnit.SECONDS);
            if (status == 200) {
                succeeded++;
            }
        }
        pool.shutdownNow();

        assertEquals(3, succeeded, "Exactly 3 orders should succeed for stock=3 without overselling or deadlocking");
        Product reloadedA = productRepository.findById(productA.getId()).orElseThrow();
        Product reloadedB = productRepository.findById(productB.getId()).orElseThrow();
        assertEquals(0, reloadedA.getStockQuantity());
        assertEquals(0, reloadedB.getStockQuantity());
    }

    @Test
    void idempotencyKeyPreventsDuplicateCheckoutOnRetry() throws Exception {
        String idempotencyKey = "idem-" + UUID.randomUUID();
        String payload = "{\"order\":{\"fulfillmentType\":\"PICKUP\",\"items\":[{\"product\":{\"id\":" + productA.getId() + "},\"quantity\":1}]}}";

        String first = mockMvc.perform(post("/api/payments/cod")
                        .header("Authorization", "Bearer " + buyerTokens.getFirst())
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andReturn().getResponse().getContentAsString();

        String second = mockMvc.perform(post("/api/payments/cod")
                        .header("Authorization", "Bearer " + buyerTokens.getFirst())
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Idempotent-Replay", "true"))
                .andReturn().getResponse().getContentAsString();

        var mapper = com.fasterxml.jackson.databind.json.JsonMapper.builder().build();
        assertEquals(mapper.readTree(first).get("id").asLong(), mapper.readTree(second).get("id").asLong());
        assertEquals(2, productRepository.findById(productA.getId()).orElseThrow().getStockQuantity());
    }
}
