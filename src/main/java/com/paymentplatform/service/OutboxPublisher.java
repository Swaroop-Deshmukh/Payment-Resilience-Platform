package com.paymentplatform.service;

import com.paymentplatform.entity.OutboxEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Component
@ConditionalOnProperty(name = "app.outbox.enabled", havingValue = "true", matchIfMissing = true)
public class OutboxPublisher {

    private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);

    private final OutboxBatchService outboxBatchService;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final String topic;
    private final int batchSize;
    private final Duration leaseDuration;
    private final int maxRetries;
    private final long baseBackoffMs;
    private final long maxBackoffMs;

    public OutboxPublisher(
            OutboxBatchService outboxBatchService,
            KafkaTemplate<String, String> kafkaTemplate,
            @Value("${app.kafka.topic.payment-events:payment-events}") String topic,
            @Value("${app.outbox.batch-size:10}") int batchSize,
            @Value("${app.outbox.lease-seconds:120}") long leaseSeconds,
            @Value("${app.outbox.max-retries:5}") int maxRetries,
            @Value("${app.outbox.base-backoff-ms:1000}") long baseBackoffMs,
            @Value("${app.outbox.max-backoff-ms:60000}") long maxBackoffMs) {
        this.outboxBatchService = outboxBatchService;
        this.kafkaTemplate = kafkaTemplate;
        this.topic = topic;
        this.batchSize = batchSize;
        this.leaseDuration = Duration.ofSeconds(leaseSeconds);
        this.maxRetries = maxRetries;
        this.baseBackoffMs = baseBackoffMs;
        this.maxBackoffMs = maxBackoffMs;
    }

    @Scheduled(fixedDelayString = "${app.outbox.poll-interval-ms:5000}")
    public void publishPendingEvents() {
        List<OutboxEvent> claimed = outboxBatchService.fetchPendingBatch(batchSize, leaseDuration);
        for (OutboxEvent event : claimed) {
            try {
                // Publish outside any open database transaction
                kafkaTemplate.send(topic, event.getAggregateId(), event.getPayload())
                        .get(5, TimeUnit.SECONDS);
                boolean updated = outboxBatchService.markPublished(event.getId(), event.getClaimToken());
                if (updated) {
                    log.info("Published outbox eventId={} type={} aggregateId={}",
                            event.getEventId(), event.getEventType(), event.getAggregateId());
                } else {
                    log.warn("Stale worker could not mark outbox eventId={} as PUBLISHED (lease reclaimed)",
                            event.getEventId());
                }
            } catch (Exception ex) {
                log.warn("Failed to publish outbox eventId={}, scheduling retry/DLQ: {}",
                        event.getEventId(), ex.getMessage());
                outboxBatchService.releaseForRetryOrDeadLetter(
                        event.getId(),
                        event.getClaimToken(),
                        ex.getMessage(),
                        maxRetries,
                        baseBackoffMs,
                        maxBackoffMs);
            }
        }
    }
}
