package com.paymentplatform.service;

import com.paymentplatform.dto.LedgerEntryResponse;
import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.TransactionDetailResponse;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.Transaction;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.TransactionRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TransactionQueryService {

    private static final int MAX_PAGE_SIZE = 50;

    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;

    public TransactionQueryService(
            TransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository) {
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
    }

    @Transactional(readOnly = true)
    public PagedResponse<TransferResponse> getMyTransactions(Long authenticatedUserId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);

        Page<Transaction> txPage = transactionRepository.findByUserId(
                authenticatedUserId, PageRequest.of(safePage, safeSize));

        List<TransferResponse> content = txPage.getContent().stream()
                .map(this::toTransferResponse)
                .toList();

        return new PagedResponse<>(
                content,
                txPage.getNumber(),
                txPage.getSize(),
                txPage.getTotalElements(),
                txPage.getTotalPages(),
                txPage.isLast()
        );
    }

    @Transactional(readOnly = true)
    public TransactionDetailResponse getTransactionByReference(
            String reference, Long authenticatedUserId, boolean isAdmin) {
        Transaction tx = transactionRepository.findByTransactionReference(reference)
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found: " + reference));

        boolean isParticipant = tx.getSourceWallet().getUser().getId().equals(authenticatedUserId)
                || tx.getDestinationWallet().getUser().getId().equals(authenticatedUserId);

        if (!isAdmin && !isParticipant) {
            throw new AccessDeniedException("You do not have permission to view transaction " + reference);
        }

        List<LedgerEntryResponse> entries = ledgerEntryRepository.findByTransactionId(tx.getId()).stream()
                .map(this::toLedgerEntryResponse)
                .toList();

        return new TransactionDetailResponse(
                tx.getTransactionReference(),
                tx.getSourceWallet().getId(),
                tx.getDestinationWallet().getId(),
                tx.getAmountPaise(),
                tx.getCurrency(),
                tx.getStatus(),
                tx.getCreatedAt(),
                tx.getCompletedAt(),
                entries
        );
    }

    private TransferResponse toTransferResponse(Transaction tx) {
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

    private LedgerEntryResponse toLedgerEntryResponse(LedgerEntry entry) {
        return new LedgerEntryResponse(
                entry.getId(),
                entry.getWallet().getId(),
                entry.getEntryType(),
                entry.getAmountPaise(),
                entry.getCreatedAt()
        );
    }
}
