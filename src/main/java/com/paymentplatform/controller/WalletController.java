package com.paymentplatform.controller;

import com.paymentplatform.dto.TopUpRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.dto.WalletResponse;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.service.WalletService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/wallets")
public class WalletController {

    private final WalletService walletService;

    public WalletController(WalletService walletService) {
        this.walletService = walletService;
    }

    @PostMapping
    public ResponseEntity<WalletResponse> createWallet(@AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(walletService.createWallet(principal.getUserId()));
    }

    @GetMapping("/me")
    public ResponseEntity<WalletResponse> getMyWallet(@AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(walletService.getMyWallet(principal.getUserId()));
    }

    @PostMapping("/me/top-up")
    public ResponseEntity<TransferResponse> topUpMyWallet(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody TopUpRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(walletService.topUpMyWallet(principal.getUserId(), request.amountPaise(), idempotencyKey));
    }

    @GetMapping("/{id}")
    public ResponseEntity<WalletResponse> getWallet(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(
                walletService.getWalletById(id, principal.getUserId(), principal.isAdmin()));
    }
}
