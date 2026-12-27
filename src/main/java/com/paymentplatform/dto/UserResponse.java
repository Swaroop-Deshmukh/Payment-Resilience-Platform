package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record UserResponse(
        Long id,
        String fullName,
        String email,
        String status,
        String role,
        OffsetDateTime createdAt
) {
}
