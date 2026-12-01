package com.orioncart.backend.repository;

import com.orioncart.backend.model.PaymentWebhook;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PaymentWebhookRepository extends JpaRepository<PaymentWebhook, Long> {
    Optional<PaymentWebhook> findByIdempotencyKey(String idempotencyKey);
}
