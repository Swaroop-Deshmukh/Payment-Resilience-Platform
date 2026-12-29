package com.paymentplatform.controller;

import com.paymentplatform.dto.AdminAuditLogResponse;
import com.paymentplatform.dto.AdminHealthResponse;
import com.paymentplatform.dto.AdminMetricsResponse;
import com.paymentplatform.dto.OutboxEventResponse;
import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.ReconciliationResponse;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.dto.UserResponse;
import com.paymentplatform.service.AdminAuditService;
import com.paymentplatform.service.AdminQueryService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminQueryService adminQueryService;
    private final AdminAuditService adminAuditService;

    public AdminController(AdminQueryService adminQueryService, AdminAuditService adminAuditService) {
        this.adminQueryService = adminQueryService;
        this.adminAuditService = adminAuditService;
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<PagedResponse<AdminAuditLogResponse>> getAuditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminAuditService.list(page, size));
    }

    @GetMapping("/health")
    public ResponseEntity<AdminHealthResponse> getSystemHealth() {
        return ResponseEntity.ok(adminQueryService.getSystemHealth());
    }

    @GetMapping("/metrics")
    public ResponseEntity<AdminMetricsResponse> getMetrics() {
        return ResponseEntity.ok(adminQueryService.getMetrics());
    }

    @GetMapping("/users")
    public ResponseEntity<PagedResponse<UserResponse>> getUsers(
            @RequestParam(required = false) String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminQueryService.getUsers(query, page, size));
    }

    @GetMapping("/transactions")
    public ResponseEntity<PagedResponse<TransferResponse>> getTransactions(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminQueryService.getTransactions(status, page, size));
    }

    @GetMapping("/outbox")
    public ResponseEntity<PagedResponse<OutboxEventResponse>> getOutboxEvents(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(adminQueryService.getOutboxEvents(status, page, size));
    }

    @GetMapping("/reconciliation")
    public ResponseEntity<ReconciliationResponse> reconcile() {
        return ResponseEntity.ok(adminQueryService.reconcile());
    }
}
