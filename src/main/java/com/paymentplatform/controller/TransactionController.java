package com.paymentplatform.controller;

import com.paymentplatform.dto.PagedResponse;
import com.paymentplatform.dto.TransactionDetailResponse;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.service.TransactionQueryService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    private final TransactionQueryService transactionQueryService;

    public TransactionController(TransactionQueryService transactionQueryService) {
        this.transactionQueryService = transactionQueryService;
    }

    @GetMapping("/me")
    public ResponseEntity<PagedResponse<TransferResponse>> getMyTransactions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(
                transactionQueryService.getMyTransactions(principal.getUserId(), page, size));
    }

    @GetMapping("/me/statement")
    public ResponseEntity<String> exportStatement(@AuthenticationPrincipal AuthenticatedUser principal) {
        var page = transactionQueryService.getMyTransactions(principal.getUserId(), 0, 50);
        StringBuilder csv = new StringBuilder("Reference,SourceWallet,DestinationWallet,AmountPaise,Currency,Status,CreatedAt\n");
        for (var tx : page.content()) {
            csv.append(tx.transactionReference()).append(',')
                    .append(tx.sourceWalletId()).append(',')
                    .append(tx.destinationWalletId()).append(',')
                    .append(tx.amountPaise()).append(',')
                    .append(tx.currency()).append(',')
                    .append(tx.status()).append(',')
                    .append(tx.createdAt()).append('\n');
        }
        return ResponseEntity.ok()
                .header("Content-Type", "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename=\"statement.csv\"")
                .body(csv.toString());
    }

    @GetMapping("/{reference}")
    public ResponseEntity<TransactionDetailResponse> getTransactionByReference(
            @PathVariable String reference,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(
                transactionQueryService.getTransactionByReference(
                        reference, principal.getUserId(), principal.isAdmin()));
    }
}
