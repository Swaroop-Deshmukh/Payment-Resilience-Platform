package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record PaymentCompletedEvent(
        String eventId,
        String eventType,
        String transactionReference,
        Long sourceWalletId,
        Long destinationWalletId,
        Long amountPaise,
        String currency,
        OffsetDateTime occurredAt
) {
}
