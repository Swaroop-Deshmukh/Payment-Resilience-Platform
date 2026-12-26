package com.paymentplatform.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record TransferRequest(
        @NotNull(message = "Source wallet ID is required")
        Long sourceWalletId,

        @NotNull(message = "Destination wallet ID is required")
        Long destinationWalletId,

        @NotNull(message = "Amount in paise is required")
        @Positive(message = "Amount in paise must be greater than zero")
        Long amountPaise
) {
}
