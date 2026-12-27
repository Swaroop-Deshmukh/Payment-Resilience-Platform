package com.paymentplatform.repository;

import com.paymentplatform.entity.ConsumerDeadLetter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConsumerDeadLetterRepository extends JpaRepository<ConsumerDeadLetter, Long> {
    Page<ConsumerDeadLetter> findAllByOrderByCreatedAtDescIdDesc(Pageable pageable);
}
