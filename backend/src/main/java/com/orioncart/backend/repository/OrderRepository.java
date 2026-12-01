package com.orioncart.backend.repository;

import com.orioncart.backend.model.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByCustomer_Id(Long customerId);

    List<Order> findByCustomer_IdOrderByCreatedAtDesc(Long customerId);

    @Query("SELECT DISTINCT o FROM Order o JOIN o.items i WHERE i.shopId = :shopId ORDER BY o.createdAt DESC")
    List<Order> findByShopIdOrderByCreatedAtDesc(@Param("shopId") Long shopId);

    long countByCustomer_Id(Long customerId);
}

