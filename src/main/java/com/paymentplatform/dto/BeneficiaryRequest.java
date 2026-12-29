package com.paymentplatform.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record BeneficiaryRequest(
        @NotNull(message = "Target wallet ID is required")
        Long targetWalletId,

        @NotBlank(message = "Nickname is required")
        @Size(max = 80, message = "Nickname must not exceed 80 characters")
        String nickname
) {
}
