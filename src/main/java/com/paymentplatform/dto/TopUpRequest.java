package com.paymentplatform.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record TopUpRequest(
        @NotNull(message = "Amount in paise is required")
        @Positive(message = "Amount in paise must be greater than zero")
        Long amountPaise
) {
}
