package com.paymentplatform.service;

import com.paymentplatform.dto.BeneficiaryRequest;
import com.paymentplatform.dto.BeneficiaryResponse;
import com.paymentplatform.entity.Beneficiary;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.InvalidTransferException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.BeneficiaryRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class BeneficiaryService {

    private final BeneficiaryRepository beneficiaryRepository;
    private final UserRepository userRepository;
    private final WalletRepository walletRepository;

    public BeneficiaryService(
            BeneficiaryRepository beneficiaryRepository,
            UserRepository userRepository,
            WalletRepository walletRepository) {
        this.beneficiaryRepository = beneficiaryRepository;
        this.userRepository = userRepository;
        this.walletRepository = walletRepository;
    }

    @Transactional(readOnly = true)
    public List<BeneficiaryResponse> listForUser(Long userId) {
        return beneficiaryRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public BeneficiaryResponse add(Long userId, BeneficiaryRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Wallet targetWallet = walletRepository.findById(request.targetWalletId())
                .orElseThrow(() -> new ResourceNotFoundException("Target wallet not found: " + request.targetWalletId()));

        if (targetWallet.getUser().getId().equals(userId)) {
            throw new InvalidTransferException("Cannot add your own wallet as a beneficiary");
        }
        if (beneficiaryRepository.findByUserIdAndTargetWalletId(userId, request.targetWalletId()).isPresent()) {
            throw new DuplicateResourceException("Beneficiary already saved for wallet #" + request.targetWalletId());
        }

        Beneficiary b = new Beneficiary();
        b.setUser(user);
        b.setTargetWallet(targetWallet);
        b.setNickname(request.nickname().trim());
        return toResponse(beneficiaryRepository.save(b));
    }

    @Transactional
    public BeneficiaryResponse updateNickname(Long userId, Long beneficiaryId, String nickname) {
        Beneficiary b = beneficiaryRepository.findById(beneficiaryId)
                .orElseThrow(() -> new ResourceNotFoundException("Beneficiary not found: " + beneficiaryId));
        if (!b.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("You do not own this beneficiary");
        }
        b.setNickname(nickname.trim());
        return toResponse(beneficiaryRepository.save(b));
    }

    @Transactional
    public void delete(Long userId, Long beneficiaryId) {
        Beneficiary b = beneficiaryRepository.findById(beneficiaryId)
                .orElseThrow(() -> new ResourceNotFoundException("Beneficiary not found: " + beneficiaryId));
        if (!b.getUser().getId().equals(userId)) {
            throw new AccessDeniedException("You do not own this beneficiary");
        }
        beneficiaryRepository.delete(b);
    }

    private BeneficiaryResponse toResponse(Beneficiary b) {
        return new BeneficiaryResponse(b.getId(), b.getTargetWallet().getId(), b.getNickname(), b.getCreatedAt());
    }
}
