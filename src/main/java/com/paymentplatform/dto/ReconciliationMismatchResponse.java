package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record ReconciliationMismatchResponse(
        Long id,
        String mismatchType,
        String entityType,
        String entityId,
        String expectedValue,
        String actualValue,
        String details,
        OffsetDateTime createdAt
) {
}
