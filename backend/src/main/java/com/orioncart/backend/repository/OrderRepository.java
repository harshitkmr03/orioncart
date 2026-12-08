package com.orioncart.backend.repository;

import com.orioncart.backend.model.Order;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;

public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByCustomer_Id(Long customerId);

    List<Order> findByCustomer_IdOrderByCreatedAtDesc(Long customerId);

    Page<Order> findByCustomer_IdOrderByCreatedAtDesc(Long customerId, Pageable pageable);

    @Query("SELECT DISTINCT o FROM Order o JOIN o.items i WHERE i.shopId = :shopId ORDER BY o.createdAt DESC")
    List<Order> findByShopIdOrderByCreatedAtDesc(@Param("shopId") Long shopId);

    @Query(value = "SELECT DISTINCT o FROM Order o JOIN o.items i WHERE i.shopId = :shopId ORDER BY o.createdAt DESC",
           countQuery = "SELECT COUNT(DISTINCT o) FROM Order o JOIN o.items i WHERE i.shopId = :shopId")
    Page<Order> findByShopIdOrderByCreatedAtDesc(@Param("shopId") Long shopId, Pageable pageable);

    @Query("SELECT o FROM Order o WHERE o.fulfillmentType <> com.orioncart.backend.model.Order$DeliveryMethod.PICKUP " +
           "AND (o.status IN :activeStatuses OR (o.driverId = :driverId AND o.status = com.orioncart.backend.model.Order$OrderStatus.DELIVERED)) " +
           "ORDER BY o.createdAt DESC")
    List<Order> findDriverQueueOrders(@Param("activeStatuses") Collection<Order.OrderStatus> activeStatuses,
                                      @Param("driverId") Long driverId);

    @Query("SELECT COALESCE(SUM(o.totalAmount), 0) FROM Order o WHERE o.status <> com.orioncart.backend.model.Order$OrderStatus.CANCELLED")
    double sumNonCancelledRevenue();

    long countByCustomer_Id(Long customerId);
}
