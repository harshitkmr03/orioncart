package com.orioncart.backend.repository;

import com.orioncart.backend.model.OutboxEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, Long> {

    @Query("SELECT o FROM OutboxEvent o WHERE o.status = :status AND (o.nextAttemptAt IS NULL OR o.nextAttemptAt <= :now) ORDER BY o.createdAt ASC")
    List<OutboxEvent> findDueEvents(@Param("status") OutboxEvent.OutboxStatus status,
                                    @Param("now") OffsetDateTime now,
                                    Pageable pageable);

    List<OutboxEvent> findTop50ByOrderByCreatedAtDesc();

    long countByStatus(OutboxEvent.OutboxStatus status);
}
