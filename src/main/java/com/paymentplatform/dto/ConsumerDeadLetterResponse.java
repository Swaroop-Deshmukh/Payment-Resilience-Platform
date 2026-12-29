package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record ConsumerDeadLetterResponse(
        Long id,
        String eventId,
        String topic,
        String errorMessage,
        String status,
        Integer replayAttempts,
        String replayedBy,
        OffsetDateTime replayedAt,
        OffsetDateTime createdAt
) {
}
