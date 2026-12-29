package com.paymentplatform.service;

import com.paymentplatform.dto.AdminHealthResponse;
import com.paymentplatform.dto.AdminMetricsResponse;
import com.paymentplatform.dto.OutboxEventResponse;
import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.ReconciliationResponse;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.dto.UserResponse;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.entity.Transaction;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.InvalidTransferException;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.OutboxEventRepository;
import com.paymentplatform.repository.TransactionRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaAdmin;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@Service
public class AdminQueryService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final java.util.Set<String> VALID_TRANSACTION_STATUSES =
            java.util.Set.of("PENDING", "COMPLETED", "FAILED");
    private static final java.util.Set<String> VALID_OUTBOX_STATUSES =
            java.util.Set.of("PENDING", "PROCESSING", "PUBLISHED");

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final JdbcTemplate jdbcTemplate;
    private final KafkaAdmin kafkaAdmin;

    public AdminQueryService(
            UserRepository userRepository,
            WalletRepository walletRepository,
            TransactionRepository transactionRepository,
            OutboxEventRepository outboxEventRepository,
            LedgerEntryRepository ledgerEntryRepository,
            JdbcTemplate jdbcTemplate,
            KafkaAdmin kafkaAdmin) {
        this.userRepository = userRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.outboxEventRepository = outboxEventRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.kafkaAdmin = kafkaAdmin;
    }

    public AdminHealthResponse getSystemHealth() {
        String pgStatus = checkPostgres();
        String kafkaStatus = checkKafka();
        String overall = ("UP".equals(pgStatus) && "UP".equals(kafkaStatus))
                ? "UP"
                : ("DOWN".equals(pgStatus) && "DOWN".equals(kafkaStatus) ? "DOWN" : "DEGRADED");
        return new AdminHealthResponse(overall, "UP", pgStatus, kafkaStatus, OffsetDateTime.now());
    }

    private String checkPostgres() {
        try {
            Integer res = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return (res != null && res == 1) ? "UP" : "DOWN";
        } catch (Exception ex) {
            return "DOWN";
        }
    }

    private String checkKafka() {
        try (var client = org.apache.kafka.clients.admin.AdminClient.create(kafkaAdmin.getConfigurationProperties())) {
            client.describeCluster().clusterId().get(3, TimeUnit.SECONDS);
            return "UP";
        } catch (Exception ex) {
            return "DOWN";
        }
    }

    @Transactional(readOnly = true)
    public AdminMetricsResponse getMetrics() {
        return new AdminMetricsResponse(
                userRepository.count(),
                walletRepository.count(),
                transactionRepository.sumCompletedVolumePaise(),
                transactionRepository.countByStatus("COMPLETED"),
                transactionRepository.countByStatus("FAILED"),
                outboxEventRepository.countByStatus("PENDING")
        );
    }

    @Transactional(readOnly = true)
    public PagedResponse<UserResponse> getUsers(String query, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        String trimmed = query == null ? null : query.trim();

        Page<User> userPage = userRepository.searchUsers(trimmed, PageRequest.of(safePage, safeSize));
        List<UserResponse> content = userPage.getContent().stream()
                .map(u -> new UserResponse(
                        u.getId(), u.getFullName(), u.getEmail(), u.getStatus(), u.getRole(), u.getCreatedAt()))
                .toList();

        return new PagedResponse<>(
                content, userPage.getNumber(), userPage.getSize(),
                userPage.getTotalElements(), userPage.getTotalPages(), userPage.isLast());
    }

    @Transactional(readOnly = true)
    public PagedResponse<TransferResponse> getTransactions(String status, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        String trimmed = status == null ? null : status.trim().toUpperCase();
        if (trimmed != null && !trimmed.isEmpty() && !VALID_TRANSACTION_STATUSES.contains(trimmed)) {
            throw new InvalidTransferException("Unsupported transaction status: " + trimmed);
        }

        Page<Transaction> txPage = transactionRepository.findByStatusOptional(
                trimmed, PageRequest.of(safePage, safeSize));
        List<TransferResponse> content = txPage.getContent().stream()
                .map(tx -> new TransferResponse(
                        tx.getTransactionReference(),
                        tx.getSourceWallet().getId(),
                        tx.getDestinationWallet().getId(),
                        tx.getAmountPaise(),
                        tx.getCurrency(),
                        tx.getStatus(),
                        tx.getCreatedAt(),
                        tx.getCompletedAt()))
                .toList();

        return new PagedResponse<>(
                content, txPage.getNumber(), txPage.getSize(),
                txPage.getTotalElements(), txPage.getTotalPages(), txPage.isLast());
    }

    @Transactional(readOnly = true)
    public PagedResponse<OutboxEventResponse> getOutboxEvents(String status, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        String trimmed = status == null ? null : status.trim().toUpperCase();
        if (trimmed != null && !trimmed.isEmpty() && !VALID_OUTBOX_STATUSES.contains(trimmed)) {
            throw new InvalidTransferException("Unsupported outbox status: " + trimmed);
        }

        Page<OutboxEvent> outboxPage = outboxEventRepository.findByStatusOptional(
                trimmed, PageRequest.of(safePage, safeSize));
        List<OutboxEventResponse> content = outboxPage.getContent().stream()
                .map(e -> new OutboxEventResponse(
                        e.getId(), e.getEventId(), e.getAggregateId(), e.getEventType(),
                        e.getStatus(), e.getRetryCount(), e.getCreatedAt(), e.getPublishedAt(), e.getLockedAt()))
                .toList();

        return new PagedResponse<>(
                content, outboxPage.getNumber(), outboxPage.getSize(),
                outboxPage.getTotalElements(), outboxPage.getTotalPages(), outboxPage.isLast());
    }

    @Transactional(readOnly = true)
    public ReconciliationResponse reconcile() {
        List<LedgerEntry> allEntries = ledgerEntryRepository.findAll();
        long totalDebits = 0L;
        long totalCredits = 0L;

        Map<Long, Long> netByWallet = new HashMap<>();
        Map<Long, List<LedgerEntry>> entriesByTx = new HashMap<>();

        for (LedgerEntry entry : allEntries) {
            long amt = entry.getAmountPaise();
            Long walletId = entry.getWallet().getId();
            if ("CREDIT".equals(entry.getEntryType())) {
                totalCredits += amt;
                netByWallet.merge(walletId, amt, Long::sum);
            } else if ("DEBIT".equals(entry.getEntryType())) {
                totalDebits += amt;
                netByWallet.merge(walletId, -amt, Long::sum);
            }
            entriesByTx.computeIfAbsent(entry.getTransaction().getId(), k -> new java.util.ArrayList<>()).add(entry);
        }

        List<Wallet> wallets = walletRepository.findAll();
        long mismatchedWallets = 0L;
        for (Wallet wallet : wallets) {
            long expected = netByWallet.getOrDefault(wallet.getId(), 0L);
            if (wallet.getBalancePaise() != expected) {
                mismatchedWallets++;
            }
        }

        List<Transaction> completedTxs = transactionRepository.findByStatus("COMPLETED");
        long invalidCompletedTxs = 0L;
        for (Transaction tx : completedTxs) {
            List<LedgerEntry> txEntries = entriesByTx.getOrDefault(tx.getId(), List.of());
            long debitCount = txEntries.stream()
                    .filter(e -> "DEBIT".equals(e.getEntryType())
                            && e.getWallet().getId().equals(tx.getSourceWallet().getId())
                            && e.getAmountPaise().equals(tx.getAmountPaise()))
                    .count();
            long creditCount = txEntries.stream()
                    .filter(e -> "CREDIT".equals(e.getEntryType())
                            && e.getWallet().getId().equals(tx.getDestinationWallet().getId())
                            && e.getAmountPaise().equals(tx.getAmountPaise()))
                    .count();
            if (txEntries.size() != 2 || debitCount != 1 || creditCount != 1) {
                invalidCompletedTxs++;
            }
        }

        return new ReconciliationResponse(
                totalDebits,
                totalCredits,
                totalDebits == totalCredits,
                mismatchedWallets,
                invalidCompletedTxs,
                wallets.size(),
                completedTxs.size()
        );
    }
}
