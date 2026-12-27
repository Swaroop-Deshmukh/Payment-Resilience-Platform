package com.paymentplatform.repository;

import com.paymentplatform.entity.Transaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {
    Optional<Transaction> findByTransactionReference(String transactionReference);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.sourceWallet.user.id = :userId
               OR t.destinationWallet.user.id = :userId
            ORDER BY t.createdAt DESC, t.id DESC
            """)
    Page<Transaction> findByUserId(@Param("userId") Long userId, Pageable pageable);

    @Query("""
            SELECT t FROM Transaction t
            WHERE (:status IS NULL OR :status = '' OR t.status = :status)
            ORDER BY t.createdAt DESC, t.id DESC
            """)
    Page<Transaction> findByStatusOptional(@Param("status") String status, Pageable pageable);

    long countByStatus(String status);

    @Query("SELECT COALESCE(SUM(t.amountPaise), 0) FROM Transaction t WHERE t.status = 'COMPLETED'")
    long sumCompletedVolumePaise();

    java.util.List<Transaction> findByStatus(String status);
}
