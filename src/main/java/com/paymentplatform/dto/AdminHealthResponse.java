package com.paymentplatform.dto;

import java.time.OffsetDateTime;

public record AdminHealthResponse(
        String overallStatus,
        String backendStatus,
        String postgresStatus,
        String kafkaStatus,
        OffsetDateTime checkedAt
) {
}
