package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record OutboxRecoveryResponse(
        Long id,
        String eventId,
        String aggregateId,
        String eventType,
        String status,
        Integer retryCount,
        OffsetDateTime nextRetryAt,
        String lastError,
        OffsetDateTime createdAt
) {
}
