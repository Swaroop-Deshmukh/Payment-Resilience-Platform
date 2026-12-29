package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record NotificationResponse(
        Long id,
        String type,
        String title,
        String message,
        boolean read,
        OffsetDateTime createdAt
) {
}
