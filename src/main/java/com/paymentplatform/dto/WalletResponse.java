package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record WalletResponse(
        Long id,
        Long userId,
        String currency,
        Long balancePaise,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
