package com.paymentplatform.repository;

import com.paymentplatform.entity.ReconciliationMismatch;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReconciliationMismatchRepository extends JpaRepository<ReconciliationMismatch, Long> {
    Page<ReconciliationMismatch> findByRunIdOrderByIdAsc(Long runId, Pageable pageable);
}
