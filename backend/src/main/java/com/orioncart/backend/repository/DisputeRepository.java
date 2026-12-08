package com.orioncart.backend.repository;

import com.orioncart.backend.model.Dispute;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface DisputeRepository extends JpaRepository<Dispute, Long> {
    List<Dispute> findByCustomer_IdOrderByRaisedAtDesc(Long customerId);

    List<Dispute> findByCustomer_IdAndOrder_IdOrderByRaisedAtDesc(Long customerId, Long orderId);

    List<Dispute> findByShop_IdOrderByRaisedAtDesc(Long shopId);

    List<Dispute> findAllByOrderByRaisedAtDesc();

    @Query("SELECT COUNT(d) FROM Dispute d WHERE UPPER(d.status) IN ('OPEN', 'IN_REVIEW')")
    long countOpenDisputes();

    boolean existsByOrder_IdAndCustomer_Id(Long orderId, Long customerId);
}
