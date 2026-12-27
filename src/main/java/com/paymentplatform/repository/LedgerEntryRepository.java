package com.paymentplatform.repository;

import com.paymentplatform.entity.LedgerEntry;
import org.springframework.data.repository.Repository;

import java.util.List;
import java.util.Optional;

/**
 * Insert-only repository for ledger entries at the application layer.
 * Exposes only save and read operations (no delete or update helpers).
 */
public interface LedgerEntryRepository extends Repository<LedgerEntry, Long> {
    LedgerEntry save(LedgerEntry entry);
    Optional<LedgerEntry> findById(Long id);
    List<LedgerEntry> findByTransactionId(Long transactionId);
    List<LedgerEntry> findByWalletId(Long walletId);
    List<LedgerEntry> findAll();
}
