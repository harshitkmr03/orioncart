package com.orioncart.backend.service;

import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.security.InMemoryRateLimiterStore;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@ExtendWith(MockitoExtension.class)
class PaymentHardeningTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private DeliveryService deliveryService;

    @InjectMocks
    private PaymentService paymentService;

    @Test
    void validateProductionSecretsRejectsDefaultWebhookSecretInProdMode() {
        ReflectionTestUtils.setField(paymentService, "allowEphemeralJwt", false);
        ReflectionTestUtils.setField(paymentService, "webhookSecret", "orioncart-dev-webhook-secret");
        ReflectionTestUtils.setField(paymentService, "razorpaySandbox", true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, paymentService::validateProductionSecrets);
        assertTrue(ex.getMessage().contains("payment.webhook.secret"));
    }

    @Test
    void validateProductionSecretsRejectsDefaultRazorpaySecretInLiveMode() {
        ReflectionTestUtils.setField(paymentService, "allowEphemeralJwt", false);
        ReflectionTestUtils.setField(paymentService, "webhookSecret", "real-prod-webhook-secret-32-chars!");
        ReflectionTestUtils.setField(paymentService, "razorpaySandbox", false);
        ReflectionTestUtils.setField(paymentService, "razorpayKeySecret", "orioncart-razorpay-sandbox-secret");

        IllegalStateException ex = assertThrows(IllegalStateException.class, paymentService::validateProductionSecrets);
        assertTrue(ex.getMessage().contains("razorpay.key.secret"));
    }

    @Test
    void createRazorpayOrderCallsRazorpayOrdersApiWhenLive() {
        ReflectionTestUtils.setField(paymentService, "razorpaySandbox", false);
        ReflectionTestUtils.setField(paymentService, "razorpayKeyId", "rzp_live_key");
        ReflectionTestUtils.setField(paymentService, "razorpayKeySecret", "rzp_live_secret");

        Shop shop = new Shop();
        shop.setId(1L);
        Product product = new Product();
        product.setId(10L);
        product.setPrice(100.0);
        product.setStockQuantity(5);
        product.setShop(shop);

        OrderItem item = new OrderItem();
        item.setProduct(product);
        item.setQuantity(2);
        Order order = new Order();
        order.setItems(List.of(item));

        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(deliveryService.calculateOrderPricing(any(), any())).thenReturn(new DeliveryService.PricingBreakdown(20, 0, "STANDARD"));

        RestTemplate mockTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(mockTemplate).build();
        server.expect(requestTo("https://api.razorpay.com/v1/orders"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("{\"id\":\"order_LiveTest9988\",\"amount\":23000}", MediaType.APPLICATION_JSON));
        paymentService.setRestTemplate(mockTemplate);

        Map<String, Object> result = paymentService.createRazorpayOrder(order, null);
        assertEquals("order_LiveTest9988", result.get("razorpayOrderId"));
        assertEquals(false, result.get("sandboxMode"));
        server.verify();
    }

    @Test
    void inMemoryRateLimiterStoreEnforcesPerKeyCapacity() {
        InMemoryRateLimiterStore store = new InMemoryRateLimiterStore();
        assertTrue(store.tryConsume("127.0.0.1:/api/auth/login", 2));
        assertTrue(store.tryConsume("127.0.0.1:/api/auth/login", 2));
        assertFalse(store.tryConsume("127.0.0.1:/api/auth/login", 2));
        assertTrue(store.tryConsume("10.0.0.1:/api/auth/login", 2));
    }
}
