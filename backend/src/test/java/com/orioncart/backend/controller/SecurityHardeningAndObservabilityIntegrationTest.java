package com.orioncart.backend.controller;

import com.orioncart.backend.model.User;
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

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:hardeningtestdb;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false"
})
class SecurityHardeningAndObservabilityIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private UserRepository userRepository;
    @Autowired private AuthService authService;
    @Autowired private org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

    private String buyerToken;
    private String sellerToken;

    @BeforeEach
    void setUp() {
        String id = UUID.randomUUID().toString().substring(0, 8);
        User buyer = new User();
        buyer.setName("Buyer");
        buyer.setEmail("buyer-" + id + "@hardening.test");
        buyer.setPassword("hashed");
        buyer.setRole(User.Role.CUSTOMER);
        buyer = userRepository.saveAndFlush(buyer);
        buyerToken = authService.createTokenForUser(buyer.getId());

        User seller = new User();
        seller.setName("Seller");
        seller.setEmail("seller-" + id + "@hardening.test");
        seller.setPassword("hashed");
        seller.setRole(User.Role.SHOPKEEPER);
        seller = userRepository.saveAndFlush(seller);
        sellerToken = authService.createTokenForUser(seller.getId());
    }

    @Test
    void registerForcesCustomerRoleEvenIfAdminRequested() throws Exception {
        String email = "esc-" + UUID.randomUUID().toString().substring(0, 8) + "@test.invalid";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Test User\",\"email\":\"" + email + "\",\"password\":\"secret123\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("CUSTOMER"));
    }

    @Test
    void demoUsernameWithoutAtSignCanLogin() throws Exception {
        User demo = new User();
        demo.setName("Demo Username");
        demo.setEmail("demo_" + UUID.randomUUID().toString().substring(0, 6));
        demo.setPassword(passwordEncoder.encode("password"));
        demo.setRole(User.Role.CUSTOMER);
        userRepository.saveAndFlush(demo);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + demo.getEmail() + "\",\"password\":\"password\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void registerWithInvalidPayloadReturns400ValidationDetails() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"email\":\"not-an-email\",\"password\":\"123\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors").isMap());
    }

    @Test
    void shopkeeperCannotAccessDriverQueue() throws Exception {
        mockMvc.perform(get("/api/driver/orders")
                        .header("Authorization", "Bearer " + sellerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void directOrderCreationEndpointIsDisabled() throws Exception {
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + buyerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isGone());
    }

    @Test
    void removedLegacyEndpointsAreNotAccessible() throws Exception {
        mockMvc.perform(get("/api/supabase/shops"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/test-mail"))
                .andExpect(status().isNotFound());
    }

    @Test
    void healthActuatorOpenApiAndCorrelationIdAreExposed() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Request-Id"))
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").exists());
    }

    @Test
    void sseTicketCanBeExchangedForStreamAccess() throws Exception {
        String ticketJson = mockMvc.perform(post("/api/realtime/ticket")
                        .header("Authorization", "Bearer " + buyerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        String ticket = com.fasterxml.jackson.databind.json.JsonMapper.builder().build()
                .readTree(ticketJson).get("ticket").asText();

        mockMvc.perform(get("/api/realtime/stream").param("ticket", ticket))
                .andExpect(status().isOk());

        // Ticket is single-use and cannot be replayed
        mockMvc.perform(get("/api/realtime/stream").param("ticket", ticket))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void razorpayRawBodySignatureVerificationRejectsTamperedPayloads() throws Exception {
        String body = "{\"event\":\"payment.captured\",\"providerPaymentId\":\"pay_missing_123\",\"idempotencyKey\":\"evt_rzp_bad\"}";
        mockMvc.perform(post("/api/payments/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Razorpay-Signature", "0000badsignature")
                        .content(body))
                .andExpect(status().isUnauthorized());
    }
}
