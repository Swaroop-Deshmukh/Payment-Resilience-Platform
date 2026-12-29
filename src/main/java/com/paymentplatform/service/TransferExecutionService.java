package com.paymentplatform.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.PaymentCompletedEvent;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.entity.IdempotencyRecord;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.entity.Transaction;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.InsufficientBalanceException;
import com.paymentplatform.exception.InvalidTransferException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.IdempotencyRecordRepository;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.OutboxEventRepository;
import com.paymentplatform.repository.TransactionRepository;
import com.paymentplatform.repository.WalletRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
public class TransferExecutionService {

    private static final String CURRENCY_INR = "INR";

    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final IdempotencyRecordRepository idempotencyRecordRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;

    public TransferExecutionService(
            WalletRepository walletRepository,
            TransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository,
            IdempotencyRecordRepository idempotencyRecordRepository,
            OutboxEventRepository outboxEventRepository,
            NotificationService notificationService,
            ObjectMapper objectMapper) {
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.idempotencyRecordRepository = idempotencyRecordRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.notificationService = notificationService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public TransferResponse executeTransfer(
            TransferRequest request,
            String idempotencyKey,
            String requestHash,
            Long authenticatedUserId,
            boolean isAdmin) {
        Long sourceId = request.sourceWalletId();
        Long destId = request.destinationWalletId();
        Long amountPaise = request.amountPaise();

        // Lock both wallets in ascending ID order to prevent deadlocks
        Long firstId = Math.min(sourceId, destId);
        Long secondId = Math.max(sourceId, destId);

        Wallet firstWallet = walletRepository.findByIdForUpdate(firstId)
                .orElseThrow(() -> new ResourceNotFoundException("Wallet not found with id: " + firstId));
        Wallet secondWallet = walletRepository.findByIdForUpdate(secondId)
                .orElseThrow(() -> new ResourceNotFoundException("Wallet not found with id: " + secondId));

        Wallet sourceWallet = sourceId.equals(firstId) ? firstWallet : secondWallet;
        Wallet destWallet = destId.equals(firstId) ? firstWallet : secondWallet;

        if (!isAdmin && !sourceWallet.getUser().getId().equals(authenticatedUserId)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "You do not own source wallet " + sourceId);
        }

        if (!CURRENCY_INR.equals(sourceWallet.getCurrency()) || !CURRENCY_INR.equals(destWallet.getCurrency())) {
            throw new InvalidTransferException("Only INR wallets are supported");
        }

        Long ownerUserId = sourceWallet.getUser().getId();
        Optional<IdempotencyRecord> existingOpt =
                idempotencyRecordRepository.findByUserIdAndIdempotencyKey(ownerUserId, idempotencyKey);
        if (existingOpt.isPresent()) {
            return handleExistingRecord(existingOpt.get(), requestHash);
        }

        IdempotencyRecord record = new IdempotencyRecord();
        record.setUser(sourceWallet.getUser());
        record.setIdempotencyKey(idempotencyKey);
        record.setRequestHash(requestHash);
        record.setStatus("IN_PROGRESS");
        idempotencyRecordRepository.saveAndFlush(record);

        if (sourceWallet.getBalancePaise() < amountPaise) {
            throw new InsufficientBalanceException("Insufficient balance in source wallet " + sourceId);
        }

        long newDestBalance;
        try {
            newDestBalance = Math.addExact(destWallet.getBalancePaise(), amountPaise);
        } catch (ArithmeticException ex) {
            throw new InvalidTransferException("Destination wallet balance overflow");
        }

        sourceWallet.setBalancePaise(sourceWallet.getBalancePaise() - amountPaise);
        destWallet.setBalancePaise(newDestBalance);
        walletRepository.save(sourceWallet);
        walletRepository.save(destWallet);

        OffsetDateTime now = OffsetDateTime.now();
        Transaction tx = new Transaction();
        tx.setTransactionReference("TXN-" + UUID.randomUUID());
        tx.setSourceWallet(sourceWallet);
        tx.setDestinationWallet(destWallet);
        tx.setAmountPaise(amountPaise);
        tx.setCurrency(CURRENCY_INR);
        tx.setStatus("COMPLETED");
        tx.setCompletedAt(now);
        Transaction savedTx = transactionRepository.save(tx);

        LedgerEntry debit = new LedgerEntry();
        debit.setTransaction(savedTx);
        debit.setWallet(sourceWallet);
        debit.setEntryType("DEBIT");
        debit.setAmountPaise(amountPaise);
        ledgerEntryRepository.save(debit);

        LedgerEntry credit = new LedgerEntry();
        credit.setTransaction(savedTx);
        credit.setWallet(destWallet);
        credit.setEntryType("CREDIT");
        credit.setAmountPaise(amountPaise);
        ledgerEntryRepository.save(credit);

        record.setTransaction(savedTx);
        record.setStatus("COMPLETED");
        idempotencyRecordRepository.save(record);

        String eventId = UUID.randomUUID().toString();
        PaymentCompletedEvent eventPayload = new PaymentCompletedEvent(
                eventId,
                "PAYMENT_COMPLETED",
                savedTx.getTransactionReference(),
                sourceWallet.getId(),
                destWallet.getId(),
                amountPaise,
                CURRENCY_INR,
                now
        );

        OutboxEvent outboxEvent = new OutboxEvent();
        outboxEvent.setEventId(eventId);
        outboxEvent.setAggregateId(savedTx.getTransactionReference());
        outboxEvent.setEventType("PAYMENT_COMPLETED");
        outboxEvent.setStatus("PENDING");
        try {
            outboxEvent.setPayload(objectMapper.writeValueAsString(eventPayload));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize PAYMENT_COMPLETED outbox event", e);
        }
        outboxEventRepository.save(outboxEvent);

        notificationService.createNotification(
                sourceWallet.getUser(),
                "OUTGOING_TRANSFER",
                "Payment Sent",
                "Sent " + amountPaise + " paise to Wallet #" + destWallet.getId()
                        + " (Ref: " + savedTx.getTransactionReference() + ")");
        notificationService.createNotification(
                destWallet.getUser(),
                "INCOMING_TRANSFER",
                "Payment Received",
                "Received " + amountPaise + " paise from Wallet #" + sourceWallet.getId()
                        + " (Ref: " + savedTx.getTransactionReference() + ")");

        return toResponse(savedTx);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    public TransferResponse resolveExistingIdempotencyRecord(Long sourceWalletId, String idempotencyKey, String requestHash) {
        Wallet sourceWallet = walletRepository.findById(sourceWalletId)
                .orElseThrow(() -> new ResourceNotFoundException("Wallet not found with id: " + sourceWalletId));
        IdempotencyRecord existing = idempotencyRecordRepository
                .findByUserIdAndIdempotencyKey(sourceWallet.getUser().getId(), idempotencyKey)
                .orElseThrow(() -> new DuplicateResourceException("Concurrent duplicate request for Idempotency-Key"));
        return handleExistingRecord(existing, requestHash);
    }

    private TransferResponse handleExistingRecord(IdempotencyRecord existing, String requestHash) {
        // Legacy records with null requestHash cannot be verified for payload equality
        if (existing.getRequestHash() == null || !existing.getRequestHash().equals(requestHash)) {
            throw new DuplicateResourceException("Idempotency-Key already used with a different request payload");
        }
        if ("COMPLETED".equals(existing.getStatus()) && existing.getTransaction() != null) {
            return toResponse(existing.getTransaction());
        }
        throw new DuplicateResourceException("A transfer with this Idempotency-Key is already in progress");
    }

    private TransferResponse toResponse(Transaction tx) {
        return new TransferResponse(
                tx.getTransactionReference(),
                tx.getSourceWallet().getId(),
                tx.getDestinationWallet().getId(),
                tx.getAmountPaise(),
                tx.getCurrency(),
                tx.getStatus(),
                tx.getCreatedAt(),
                tx.getCompletedAt()
        );
    }
}
