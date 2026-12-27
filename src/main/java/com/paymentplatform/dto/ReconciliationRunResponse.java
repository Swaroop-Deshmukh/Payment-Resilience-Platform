package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record ReconciliationRunResponse(
        Long id,
        String status,
        long totalDebitsPaise,
        long totalCreditsPaise,
        boolean ledgerBalanced,
        long mismatchedWalletsCount,
        long invalidCompletedTransactionsCount,
        long totalWalletsChecked,
        long totalCompletedTransactionsChecked,
        OffsetDateTime startedAt,
        OffsetDateTime completedAt
) {
}
