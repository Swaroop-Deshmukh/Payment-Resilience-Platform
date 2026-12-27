package com.paymentplatform.dto;

public record AdminMetricsResponse(
        long totalUsers,
        long totalWallets,
        long totalVolumePaise,
        long completedCount,
        long failedCount,
        long pendingOutboxCount
) {
}
