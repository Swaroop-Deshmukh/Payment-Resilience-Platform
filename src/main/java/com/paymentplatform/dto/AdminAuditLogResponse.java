package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record AdminAuditLogResponse(
        Long id,
        String adminEmail,
        String action,
        String targetResource,
        String result,
        String details,
        OffsetDateTime createdAt
) {
}
