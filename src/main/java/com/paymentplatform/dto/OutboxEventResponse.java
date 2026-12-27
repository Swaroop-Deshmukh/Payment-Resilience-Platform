package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record OutboxEventResponse(
        Long id,
        String eventId,
        String aggregateId,
        String eventType,
        String status,
        Integer retryCount,
        OffsetDateTime createdAt,
        OffsetDateTime publishedAt,
        OffsetDateTime lockedAt
) {
}
