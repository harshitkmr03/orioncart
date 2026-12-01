package com.orioncart.backend.repository;

import com.orioncart.backend.model.Coupon;
import org.springframework.data.jpa.repository.JpaRepository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CouponRepository extends JpaRepository<Coupon, Long> {
    Optional<Coupon> findByCodeIgnoreCase(String code);

    List<Coupon> findByShopIdOrderByCreatedAtDesc(Long shopId);

    List<Coupon> findByScopeIgnoreCaseOrderByCreatedAtDesc(String scope);

    List<Coupon> findAllByOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Coupon c WHERE LOWER(c.code) = LOWER(:code)")
    Optional<Coupon> findByCodeForUpdate(@Param("code") String code);
}

