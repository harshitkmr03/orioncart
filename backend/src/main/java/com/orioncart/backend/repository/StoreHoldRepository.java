package com.orioncart.backend.repository;

import com.orioncart.backend.model.StoreHold;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StoreHoldRepository extends JpaRepository<StoreHold, Long> {
    List<StoreHold> findByShopIdOrderByCreatedAtDesc(Long shopId);
    List<StoreHold> findByCustomerIdOrderByCreatedAtDesc(Long customerId);
    List<StoreHold> findByStatusOrderByCreatedAtAsc(StoreHold.HoldStatus status);
}
