package com.paymentplatform.controller;

import com.paymentplatform.dto.ConsumerDeadLetterResponse;
import com.paymentplatform.dto.OutboxRecoveryResponse;
import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.ReconciliationMismatchResponse;
import com.paymentplatform.dto.ReconciliationRunResponse;
import com.paymentplatform.entity.ConsumerDeadLetter;
import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.repository.ConsumerDeadLetterRepository;
import com.paymentplatform.repository.OutboxEventRepository;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.service.AdminAuditService;
import com.paymentplatform.service.ConsumerDeadLetterReplayService;
import com.paymentplatform.service.OutboxBatchService;
import com.paymentplatform.service.ReconciliationService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/recovery")
public class AdminRecoveryController {

    private static final int MAX_PAGE_SIZE = 50;

    private final OutboxEventRepository outboxEventRepository;
    private final OutboxBatchService outboxBatchService;
    private final ConsumerDeadLetterRepository consumerDeadLetterRepository;
    private final ConsumerDeadLetterReplayService consumerDeadLetterReplayService;
    private final ReconciliationService reconciliationService;
    private final AdminAuditService adminAuditService;

    public AdminRecoveryController(
            OutboxEventRepository outboxEventRepository,
            OutboxBatchService outboxBatchService,
            ConsumerDeadLetterRepository consumerDeadLetterRepository,
            ConsumerDeadLetterReplayService consumerDeadLetterReplayService,
            ReconciliationService reconciliationService,
            AdminAuditService adminAuditService) {
        this.outboxEventRepository = outboxEventRepository;
        this.outboxBatchService = outboxBatchService;
        this.consumerDeadLetterRepository = consumerDeadLetterRepository;
        this.consumerDeadLetterReplayService = consumerDeadLetterReplayService;
        this.reconciliationService = reconciliationService;
        this.adminAuditService = adminAuditService;
    }

    @GetMapping("/outbox/failed")
    public ResponseEntity<PagedResponse<OutboxRecoveryResponse>> getFailedOrDeadLetterOutbox(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Page<OutboxEvent> p = outboxEventRepository.findFailedOrDeadLetter(PageRequest.of(safePage, safeSize));
        return ResponseEntity.ok(new PagedResponse<>(
                p.getContent().stream().map(this::toOutboxRecoveryResponse).toList(),
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isLast()));
    }

    @PostMapping("/outbox/{id}/retry")
    public ResponseEntity<OutboxRecoveryResponse> retryOutboxEvent(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        OutboxEvent requeued = outboxBatchService.requeueEvent(id);
        adminAuditService.record(principal.getUsername(), "OUTBOX_REQUEUE", "outbox_events/" + id,
                "SUCCESS", "Requeued outbox event " + requeued.getEventId());
        return ResponseEntity.ok(toOutboxRecoveryResponse(requeued));
    }

    @GetMapping("/consumer-dead-letters")
    public ResponseEntity<PagedResponse<ConsumerDeadLetterResponse>> getConsumerDeadLetters(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        var p = consumerDeadLetterRepository.findAllByOrderByCreatedAtDescIdDesc(PageRequest.of(safePage, safeSize));
        return ResponseEntity.ok(new PagedResponse<>(
                p.getContent().stream().map(this::toConsumerDeadLetterResponse).toList(),
                p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isLast()));
    }

    @PostMapping("/consumer-dead-letters/{id}/replay")
    public ResponseEntity<ConsumerDeadLetterResponse> replayConsumerDeadLetter(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        ConsumerDeadLetter replayed = consumerDeadLetterReplayService.replay(id, principal.getUsername());
        adminAuditService.record(principal.getUsername(), "CONSUMER_DLQ_REPLAY", "consumer_dead_letters/" + id,
                replayed.getStatus(), "Replayed consumer dead-letter record #" + id);
        return ResponseEntity.ok(toConsumerDeadLetterResponse(replayed));
    }

    @PostMapping("/reconciliation/run")
    public ResponseEntity<ReconciliationRunResponse> triggerReconciliation(
            @AuthenticationPrincipal AuthenticatedUser principal) {
        ReconciliationRunResponse run = reconciliationService.runAndRecordReconciliation();
        adminAuditService.record(principal.getUsername(), "RECONCILIATION_RUN", "reconciliation_runs/" + run.id(),
                run.status(), "Triggered manual reconciliation run #" + run.id());
        return ResponseEntity.ok(run);
    }

    @GetMapping("/reconciliation/runs")
    public ResponseEntity<PagedResponse<ReconciliationRunResponse>> getReconciliationRuns(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(reconciliationService.getRuns(page, size));
    }

    @GetMapping("/reconciliation/runs/{runId}/mismatches")
    public ResponseEntity<PagedResponse<ReconciliationMismatchResponse>> getReconciliationMismatches(
            @PathVariable Long runId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(reconciliationService.getMismatches(runId, page, size));
    }

    private OutboxRecoveryResponse toOutboxRecoveryResponse(OutboxEvent e) {
        return new OutboxRecoveryResponse(
                e.getId(), e.getEventId(), e.getAggregateId(), e.getEventType(),
                e.getStatus(), e.getRetryCount(), e.getNextRetryAt(), e.getLastError(), e.getCreatedAt());
    }

    private ConsumerDeadLetterResponse toConsumerDeadLetterResponse(ConsumerDeadLetter d) {
        return new ConsumerDeadLetterResponse(
                d.getId(), d.getEventId(), d.getTopic(), d.getErrorMessage(),
                d.getStatus(), d.getReplayAttempts(), d.getReplayedBy(), d.getReplayedAt(), d.getCreatedAt());
    }
}
