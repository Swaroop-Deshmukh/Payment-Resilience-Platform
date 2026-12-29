package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record BeneficiaryResponse(
        Long id,
        Long targetWalletId,
        String nickname,
        OffsetDateTime createdAt
) {
}
