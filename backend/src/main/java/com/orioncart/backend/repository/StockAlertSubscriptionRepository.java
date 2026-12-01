package com.orioncart.backend.repository;

import com.orioncart.backend.model.StockAlertSubscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StockAlertSubscriptionRepository extends JpaRepository<StockAlertSubscription, Long> {
    Optional<StockAlertSubscription> findByProductIdAndUserId(Long productId, Long userId);
    List<StockAlertSubscription> findByProductIdAndNotifiedAtIsNull(Long productId);
}
