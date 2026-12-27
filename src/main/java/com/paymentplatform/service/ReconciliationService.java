package com.paymentplatform.service;

import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.ReconciliationMismatchResponse;
import com.paymentplatform.dto.ReconciliationRunResponse;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.ReconciliationMismatch;
import com.paymentplatform.entity.ReconciliationRun;
import com.paymentplatform.entity.Transaction;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.ReconciliationMismatchRepository;
import com.paymentplatform.repository.ReconciliationRunRepository;
import com.paymentplatform.repository.TransactionRepository;
import com.paymentplatform.repository.WalletRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReconciliationService {

    private static final int MAX_PAGE_SIZE = 50;

    private final LedgerEntryRepository ledgerEntryRepository;
    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final ReconciliationRunRepository runRepository;
    private final ReconciliationMismatchRepository mismatchRepository;

    public ReconciliationService(
            LedgerEntryRepository ledgerEntryRepository,
            WalletRepository walletRepository,
            TransactionRepository transactionRepository,
            ReconciliationRunRepository runRepository,
            ReconciliationMismatchRepository mismatchRepository) {
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.walletRepository = walletRepository;
        this.transactionRepository = transactionRepository;
        this.runRepository = runRepository;
        this.mismatchRepository = mismatchRepository;
    }

    @Transactional
    public ReconciliationRunResponse runAndRecordReconciliation() {
        OffsetDateTime startedAt = OffsetDateTime.now();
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
            entriesByTx.computeIfAbsent(entry.getTransaction().getId(), k -> new ArrayList<>()).add(entry);
        }

        List<ReconciliationMismatch> mismatches = new ArrayList<>();
        List<Wallet> wallets = walletRepository.findAll();
        long mismatchedWallets = 0L;
        for (Wallet wallet : wallets) {
            long expected = netByWallet.getOrDefault(wallet.getId(), 0L);
            if (wallet.getBalancePaise() != expected) {
                mismatchedWallets++;
                ReconciliationMismatch m = new ReconciliationMismatch();
                m.setMismatchType("WALLET_BALANCE_MISMATCH");
                m.setEntityType("WALLET");
                m.setEntityId(String.valueOf(wallet.getId()));
                m.setExpectedValue(String.valueOf(expected));
                m.setActualValue(String.valueOf(wallet.getBalancePaise()));
                m.setDetails("Wallet balance does not match net ledger entries");
                mismatches.add(m);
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
                ReconciliationMismatch m = new ReconciliationMismatch();
                m.setMismatchType("TX_LEDGER_INTEGRITY");
                m.setEntityType("TRANSACTION");
                m.setEntityId(tx.getTransactionReference());
                m.setExpectedValue("2 entries (1 DEBIT, 1 CREDIT) for " + tx.getAmountPaise());
                m.setActualValue(txEntries.size() + " entries (debits=" + debitCount + ", credits=" + creditCount + ")");
                m.setDetails("Completed transaction ledger entries are missing, duplicated, or inconsistent");
                mismatches.add(m);
            }
        }

        boolean balanced = (totalDebits == totalCredits) && mismatchedWallets == 0 && invalidCompletedTxs == 0;
        ReconciliationRun run = new ReconciliationRun();
        run.setStatus(balanced ? "BALANCED" : "MISMATCH_DETECTED");
        run.setTotalDebitsPaise(totalDebits);
        run.setTotalCreditsPaise(totalCredits);
        run.setLedgerBalanced(totalDebits == totalCredits);
        run.setMismatchedWalletsCount(mismatchedWallets);
        run.setInvalidCompletedTransactionsCount(invalidCompletedTxs);
        run.setTotalWalletsChecked((long) wallets.size());
        run.setTotalCompletedTransactionsChecked((long) completedTxs.size());
        run.setStartedAt(startedAt);
        run.setCompletedAt(OffsetDateTime.now());
        ReconciliationRun savedRun = runRepository.save(run);

        for (ReconciliationMismatch m : mismatches) {
            m.setRun(savedRun);
        }
        mismatchRepository.saveAll(mismatches);

        return toRunResponse(savedRun);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ReconciliationRunResponse> getRuns(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<ReconciliationRun> p = runRepository.findAllByOrderByStartedAtDescIdDesc(PageRequest.of(safePage, safeSize));
        return new PagedResponse<>(
                p.getContent().stream().map(this::toRunResponse).toList(),
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isLast());
    }

    @Transactional(readOnly = true)
    public PagedResponse<ReconciliationMismatchResponse> getMismatches(Long runId, int page, int size) {
        if (!runRepository.existsById(runId)) {
            throw new ResourceNotFoundException("Reconciliation run not found: " + runId);
        }
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<ReconciliationMismatch> p = mismatchRepository.findByRunIdOrderByIdAsc(runId, PageRequest.of(safePage, safeSize));
        return new PagedResponse<>(
                p.getContent().stream().map(m -> new ReconciliationMismatchResponse(
                        m.getId(), m.getMismatchType(), m.getEntityType(), m.getEntityId(),
                        m.getExpectedValue(), m.getActualValue(), m.getDetails(), m.getCreatedAt())).toList(),
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isLast());
    }

    private ReconciliationRunResponse toRunResponse(ReconciliationRun r) {
        return new ReconciliationRunResponse(
                r.getId(), r.getStatus(), r.getTotalDebitsPaise(), r.getTotalCreditsPaise(),
                r.getLedgerBalanced(), r.getMismatchedWalletsCount(), r.getInvalidCompletedTransactionsCount(),
                r.getTotalWalletsChecked(), r.getTotalCompletedTransactionsChecked(),
                r.getStartedAt(), r.getCompletedAt());
    }
}
