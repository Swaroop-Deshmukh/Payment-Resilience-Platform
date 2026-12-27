package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record LedgerEntryResponse(
        Long id,
        Long walletId,
        String entryType,
        Long amountPaise,
        OffsetDateTime createdAt
) {
}
