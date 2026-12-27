package com.paymentplatform.service;

import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.exception.InvalidTransferException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.OutboxEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class OutboxBatchService {

    private final OutboxEventRepository outboxEventRepository;

    public OutboxBatchService(OutboxEventRepository outboxEventRepository) {
        this.outboxEventRepository = outboxEventRepository;
    }

    @Transactional
    public List<OutboxEvent> fetchPendingBatch(int batchSize, Duration leaseDuration) {
        OffsetDateTime now = OffsetDateTime.now();
        outboxEventRepository.reclaimStaleProcessingEvents(now.minus(leaseDuration));

        List<OutboxEvent> pending = outboxEventRepository.findPendingForUpdateSkipLocked(batchSize, now);
        for (OutboxEvent event : pending) {
            event.setStatus("PROCESSING");
            event.setLockedAt(now);
            event.setClaimToken(UUID.randomUUID().toString());
        }
        return outboxEventRepository.saveAll(pending);
    }

    @Transactional
    public boolean markPublished(Long outboxId, String claimToken) {
        return outboxEventRepository.markPublishedIfClaimed(outboxId, claimToken, OffsetDateTime.now()) > 0;
    }

    @Transactional
    public boolean releaseToPending(Long outboxId, String claimToken) {
        return releaseForRetryOrDeadLetter(outboxId, claimToken, "Transient publish failure", 5, 1000L, 60000L);
    }

    @Transactional
    public boolean releaseForRetryOrDeadLetter(
            Long outboxId,
            String claimToken,
            String errorMessage,
            int maxRetries,
            long baseBackoffMs,
            long maxBackoffMs) {
        OutboxEvent event = outboxEventRepository.findById(outboxId).orElse(null);
        if (event == null || !"PROCESSING".equals(event.getStatus()) || !claimToken.equals(event.getClaimToken())) {
            return false;
        }

        String truncatedError = errorMessage == null ? "Unknown error"
                : (errorMessage.length() > 500 ? errorMessage.substring(0, 500) : errorMessage);
        int nextAttempt = event.getRetryCount() + 1;

        if (nextAttempt >= maxRetries) {
            return outboxEventRepository.markDeadLetterIfClaimed(outboxId, claimToken, truncatedError) > 0;
        }

        long expDelay = Math.min(maxBackoffMs, baseBackoffMs * (1L << Math.min(nextAttempt - 1, 10)));
        long jitter = expDelay > 0 ? ThreadLocalRandom.current().nextLong(0, Math.max(1L, expDelay / 4)) : 0L;
        OffsetDateTime nextRetryAt = OffsetDateTime.now().plus(Duration.ofMillis(expDelay + jitter));

        return outboxEventRepository.releaseForRetryIfClaimed(outboxId, claimToken, nextRetryAt, truncatedError) > 0;
    }

    @Transactional
    public OutboxEvent requeueEvent(Long outboxId) {
        OutboxEvent event = outboxEventRepository.findById(outboxId)
                .orElseThrow(() -> new ResourceNotFoundException("Outbox event not found: " + outboxId));
        if ("PUBLISHED".equals(event.getStatus())) {
            throw new InvalidTransferException("Cannot requeue an already PUBLISHED outbox event");
        }
        if ("PROCESSING".equals(event.getStatus())) {
            throw new InvalidTransferException("Cannot requeue an event currently PROCESSING");
        }
        event.setStatus("PENDING");
        event.setRetryCount(0);
        event.setNextRetryAt(null);
        event.setLastError(null);
        return outboxEventRepository.save(event);
    }
}
