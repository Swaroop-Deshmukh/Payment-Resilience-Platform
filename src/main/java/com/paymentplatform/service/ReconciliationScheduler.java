package com.paymentplatform.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "app.reconciliation.enabled", havingValue = "true", matchIfMissing = true)
public class ReconciliationScheduler {

    private static final Logger log = LoggerFactory.getLogger(ReconciliationScheduler.class);

    private final ReconciliationService reconciliationService;

    public ReconciliationScheduler(ReconciliationService reconciliationService) {
        this.reconciliationService = reconciliationService;
    }

    @Scheduled(fixedDelayString = "${app.reconciliation.interval-ms:300000}")
    public void runScheduledReconciliation() {
        var result = reconciliationService.runAndRecordReconciliation();
        log.info("Scheduled reconciliation runId={} status={} mismatchedWallets={} invalidTxs={}",
                result.id(), result.status(), result.mismatchedWalletsCount(), result.invalidCompletedTransactionsCount());
    }
}
