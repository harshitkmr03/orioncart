package com.orioncart.backend.repository;

import com.orioncart.backend.model.StockAdjustmentEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface StockAdjustmentEventRepository extends JpaRepository<StockAdjustmentEvent, Long> {
    Optional<StockAdjustmentEvent> findByEventId(String eventId);
}
