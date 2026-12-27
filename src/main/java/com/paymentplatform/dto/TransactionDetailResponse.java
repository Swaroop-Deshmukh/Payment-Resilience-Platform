package com.paymentplatform.dto;

import java.time.OffsetDateTime;
import java.util.List;

public record TransactionDetailResponse(
        String transactionReference,
        Long sourceWalletId,
        Long destinationWalletId,
        Long amountPaise,
        String currency,
        String status,
        OffsetDateTime createdAt,
        OffsetDateTime completedAt,
        List<LedgerEntryResponse> ledgerEntries
) {
}
