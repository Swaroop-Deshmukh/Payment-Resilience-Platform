package com.paymentplatform.service;

import com.paymentplatform.entity.ConsumerDeadLetter;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.ConsumerDeadLetterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

@Service
public class ConsumerDeadLetterReplayService {

    private final ConsumerDeadLetterRepository deadLetterRepository;
    private final PaymentEventConsumer paymentEventConsumer;

    public ConsumerDeadLetterReplayService(
            ConsumerDeadLetterRepository deadLetterRepository,
            PaymentEventConsumer paymentEventConsumer) {
        this.deadLetterRepository = deadLetterRepository;
        this.paymentEventConsumer = paymentEventConsumer;
    }

    @Transactional
    public ConsumerDeadLetter replay(Long id, String adminEmail) {
        ConsumerDeadLetter dlq = deadLetterRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Consumer dead-letter record not found: " + id));

        if ("REPLAYED".equals(dlq.getStatus())) {
            throw new DuplicateResourceException("Dead-letter record " + id + " has already been replayed");
        }

        dlq.setReplayAttempts(dlq.getReplayAttempts() + 1);
        dlq.setReplayedBy(adminEmail);
        dlq.setReplayedAt(OffsetDateTime.now());

        long beforeCount = deadLetterRepository.count();
        paymentEventConsumer.handlePaymentEvent(dlq.getPayload());
        long afterCount = deadLetterRepository.count();

        // If handlePaymentEvent recorded a new DLQ row, the payload is still invalid
        if (afterCount > beforeCount) {
            dlq.setStatus("FAILED");
        } else {
            dlq.setStatus("REPLAYED");
        }

        return deadLetterRepository.save(dlq);
    }
}
