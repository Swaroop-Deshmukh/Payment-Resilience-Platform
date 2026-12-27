package com.paymentplatform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.OffsetDateTime;

@Entity
@Table(name = "reconciliation_runs")
public class ReconciliationRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "status", nullable = false, length = 20)
    private String status;

    @Column(name = "total_debits_paise", nullable = false)
    private Long totalDebitsPaise;

    @Column(name = "total_credits_paise", nullable = false)
    private Long totalCreditsPaise;

    @Column(name = "ledger_balanced", nullable = false)
    private Boolean ledgerBalanced;

    @Column(name = "mismatched_wallets_count", nullable = false)
    private Long mismatchedWalletsCount;

    @Column(name = "invalid_completed_transactions_count", nullable = false)
    private Long invalidCompletedTransactionsCount;

    @Column(name = "total_wallets_checked", nullable = false)
    private Long totalWalletsChecked;

    @Column(name = "total_completed_transactions_checked", nullable = false)
    private Long totalCompletedTransactionsChecked;

    @Column(name = "started_at", nullable = false)
    private OffsetDateTime startedAt;

    @Column(name = "completed_at", nullable = false)
    private OffsetDateTime completedAt;

    public Long getId() { return id; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getTotalDebitsPaise() { return totalDebitsPaise; }
    public void setTotalDebitsPaise(Long totalDebitsPaise) { this.totalDebitsPaise = totalDebitsPaise; }
    public Long getTotalCreditsPaise() { return totalCreditsPaise; }
    public void setTotalCreditsPaise(Long totalCreditsPaise) { this.totalCreditsPaise = totalCreditsPaise; }
    public Boolean getLedgerBalanced() { return ledgerBalanced; }
    public void setLedgerBalanced(Boolean ledgerBalanced) { this.ledgerBalanced = ledgerBalanced; }
    public Long getMismatchedWalletsCount() { return mismatchedWalletsCount; }
    public void setMismatchedWalletsCount(Long mismatchedWalletsCount) { this.mismatchedWalletsCount = mismatchedWalletsCount; }
    public Long getInvalidCompletedTransactionsCount() { return invalidCompletedTransactionsCount; }
    public void setInvalidCompletedTransactionsCount(Long invalidCompletedTransactionsCount) { this.invalidCompletedTransactionsCount = invalidCompletedTransactionsCount; }
    public Long getTotalWalletsChecked() { return totalWalletsChecked; }
    public void setTotalWalletsChecked(Long totalWalletsChecked) { this.totalWalletsChecked = totalWalletsChecked; }
    public Long getTotalCompletedTransactionsChecked() { return totalCompletedTransactionsChecked; }
    public void setTotalCompletedTransactionsChecked(Long totalCompletedTransactionsChecked) { this.totalCompletedTransactionsChecked = totalCompletedTransactionsChecked; }
    public OffsetDateTime getStartedAt() { return startedAt; }
    public void setStartedAt(OffsetDateTime startedAt) { this.startedAt = startedAt; }
    public OffsetDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(OffsetDateTime completedAt) { this.completedAt = completedAt; }
}
