package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record TransferResponse(
        String transactionReference,
        Long sourceWalletId,
        Long destinationWalletId,
        Long amountPaise,
        String currency,
        String status,
        OffsetDateTime createdAt,
        OffsetDateTime completedAt
) {
}
