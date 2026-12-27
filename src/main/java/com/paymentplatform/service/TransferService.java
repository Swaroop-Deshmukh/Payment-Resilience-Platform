package com.paymentplatform.service;

import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.exception.InvalidTransferException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

@Service
public class TransferService {

    private final TransferExecutionService transferExecutionService;

    public TransferService(TransferExecutionService transferExecutionService) {
        this.transferExecutionService = transferExecutionService;
    }

    public TransferResponse transfer(
            TransferRequest request,
            String idempotencyKey,
            Long authenticatedUserId,
            boolean isAdmin) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new InvalidTransferException("Idempotency-Key header is required");
        }
        if (request.sourceWalletId().equals(request.destinationWalletId())) {
            throw new InvalidTransferException("Source and destination wallets must be different");
        }

        String requestHash = computeRequestHash(request);
        try {
            return transferExecutionService.executeTransfer(
                    request, idempotencyKey.trim(), requestHash, authenticatedUserId, isAdmin);
        } catch (DataIntegrityViolationException ex) {
            if (!isIdempotencyConstraintViolation(ex)) {
                throw ex;
            }
            // Resolve in a fresh transaction so we never touch the rolled-back transaction
            return transferExecutionService.resolveExistingIdempotencyRecord(
                    request.sourceWalletId(), idempotencyKey.trim(), requestHash);
        }
    }

    private boolean isIdempotencyConstraintViolation(Throwable ex) {
        Throwable current = ex;
        while (current != null) {
            if (current instanceof org.hibernate.exception.ConstraintViolationException cve) {
                String constraintName = cve.getConstraintName();
                if (constraintName != null && constraintName.toLowerCase().contains("uq_idempotency_user_key")) {
                    return true;
                }
            }
            String msg = current.getMessage();
            if (msg != null && msg.toLowerCase().contains("uq_idempotency_user_key")) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private String computeRequestHash(TransferRequest request) {
        String canonical = request.sourceWalletId() + ":" + request.destinationWalletId()
                + ":" + request.amountPaise() + ":INR";
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}
