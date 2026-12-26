package com.paymentplatform.service;

import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.repository.OutboxEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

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

        List<OutboxEvent> pending = outboxEventRepository.findPendingForUpdateSkipLocked(batchSize);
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
        return outboxEventRepository.releaseToPendingIfClaimed(outboxId, claimToken) > 0;
    }
}
