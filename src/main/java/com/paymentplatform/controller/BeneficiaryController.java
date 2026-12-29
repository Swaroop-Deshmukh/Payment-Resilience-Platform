package com.paymentplatform.controller;

import com.paymentplatform.dto.BeneficiaryRequest;
import com.paymentplatform.dto.BeneficiaryResponse;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.service.BeneficiaryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/beneficiaries")
public class BeneficiaryController {

    private final BeneficiaryService beneficiaryService;

    public BeneficiaryController(BeneficiaryService beneficiaryService) {
        this.beneficiaryService = beneficiaryService;
    }

    @GetMapping
    public ResponseEntity<List<BeneficiaryResponse>> list(@AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.ok(beneficiaryService.listForUser(principal.getUserId()));
    }

    @PostMapping
    public ResponseEntity<BeneficiaryResponse> add(
            @Valid @RequestBody BeneficiaryRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(beneficiaryService.add(principal.getUserId(), request));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<BeneficiaryResponse> updateNickname(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        String nickname = body.getOrDefault("nickname", "").trim();
        if (nickname.isEmpty()) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(beneficiaryService.updateNickname(principal.getUserId(), id, nickname));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser principal) {
        beneficiaryService.delete(principal.getUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
