package com.paymentplatform.repository;

import com.paymentplatform.entity.OutboxEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, Long> {

    @Query(value = """
            SELECT * FROM outbox_events
            WHERE status = 'PENDING'
              AND (next_retry_at IS NULL OR next_retry_at <= :now)
            ORDER BY created_at ASC
            LIMIT :limit
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<OutboxEvent> findPendingForUpdateSkipLocked(@Param("limit") int limit, @Param("now") OffsetDateTime now);

    @Modifying
    @Query("""
            UPDATE OutboxEvent e
            SET e.status = 'PUBLISHED', e.publishedAt = :publishedAt, e.lockedAt = null, e.claimToken = null, e.lastError = null
            WHERE e.id = :id AND e.status = 'PROCESSING' AND e.claimToken = :claimToken
            """)
    int markPublishedIfClaimed(@Param("id") Long id,
                               @Param("claimToken") String claimToken,
                               @Param("publishedAt") OffsetDateTime publishedAt);

    @Modifying
    @Query("""
            UPDATE OutboxEvent e
            SET e.status = 'PENDING', e.retryCount = e.retryCount + 1, e.nextRetryAt = :nextRetryAt,
                e.lastError = :lastError, e.lockedAt = null, e.claimToken = null
            WHERE e.id = :id AND e.status = 'PROCESSING' AND e.claimToken = :claimToken
            """)
    int releaseForRetryIfClaimed(@Param("id") Long id,
                                 @Param("claimToken") String claimToken,
                                 @Param("nextRetryAt") OffsetDateTime nextRetryAt,
                                 @Param("lastError") String lastError);

    @Modifying
    @Query("""
            UPDATE OutboxEvent e
            SET e.status = 'DEAD_LETTER', e.retryCount = e.retryCount + 1,
                e.lastError = :lastError, e.lockedAt = null, e.claimToken = null
            WHERE e.id = :id AND e.status = 'PROCESSING' AND e.claimToken = :claimToken
            """)
    int markDeadLetterIfClaimed(@Param("id") Long id,
                                @Param("claimToken") String claimToken,
                                @Param("lastError") String lastError);

    @Query("""
            SELECT e FROM OutboxEvent e
            WHERE e.status = 'DEAD_LETTER' OR (e.status = 'PENDING' AND e.retryCount > 0)
            ORDER BY e.createdAt DESC, e.id DESC
            """)
    Page<OutboxEvent> findFailedOrDeadLetter(Pageable pageable);

    @Modifying
    @Query("""
            UPDATE OutboxEvent e
            SET e.status = 'PENDING', e.lockedAt = null, e.claimToken = null
            WHERE e.status = 'PROCESSING' AND e.lockedAt < :cutoff
            """)
    int reclaimStaleProcessingEvents(@Param("cutoff") OffsetDateTime cutoff);

    Optional<OutboxEvent> findByAggregateId(String aggregateId);

    List<OutboxEvent> findByStatus(String status);

    long countByStatus(String status);

    @Query("""
            SELECT e FROM OutboxEvent e
            WHERE (:status IS NULL OR :status = '' OR e.status = :status)
            ORDER BY e.createdAt DESC, e.id DESC
            """)
    Page<OutboxEvent> findByStatusOptional(@Param("status") String status, Pageable pageable);
}
