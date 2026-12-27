package com.paymentplatform.dto;

public record ReconciliationResponse(
        long totalDebitsPaise,
        long totalCreditsPaise,
        boolean ledgerBalanced,
        long mismatchedWalletsCount,
        long invalidCompletedTransactionsCount,
        long totalWalletsChecked,
        long totalCompletedTransactionsChecked
) {
}
