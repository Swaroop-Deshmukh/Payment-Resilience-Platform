package com.paymentplatform.service;

import com.paymentplatform.dto.CreateWalletRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.dto.WalletResponse;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WalletService {

    private static final String DEFAULT_CURRENCY = "INR";
    private static final String SYSTEM_FUNDING_EMAIL = "system-funding@paymentplatform.internal";

    private final WalletRepository walletRepository;
    private final UserRepository userRepository;
    private final TransferService transferService;

    public WalletService(
            WalletRepository walletRepository,
            UserRepository userRepository,
            TransferService transferService) {
        this.walletRepository = walletRepository;
        this.userRepository = userRepository;
        this.transferService = transferService;
    }

    @Transactional
    public WalletResponse createWallet(Long authenticatedUserId) {
        User user = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + authenticatedUserId));

        if (walletRepository.findByUserIdAndCurrency(user.getId(), DEFAULT_CURRENCY).isPresent()) {
            throw new DuplicateResourceException(
                    "User " + user.getId() + " already has an " + DEFAULT_CURRENCY + " wallet");
        }

        Wallet wallet = new Wallet();
        wallet.setUser(user);
        wallet.setCurrency(DEFAULT_CURRENCY);
        wallet.setBalancePaise(0L);
        Wallet saved = walletRepository.save(wallet);

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public WalletResponse getMyWallet(Long authenticatedUserId) {
        Wallet wallet = walletRepository.findByUserIdAndCurrency(authenticatedUserId, DEFAULT_CURRENCY)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No " + DEFAULT_CURRENCY + " wallet found for user " + authenticatedUserId));
        return toResponse(wallet);
    }

    public TransferResponse topUpMyWallet(Long authenticatedUserId, Long amountPaise, String idempotencyKey) {
        Wallet userWallet = walletRepository.findByUserIdAndCurrency(authenticatedUserId, DEFAULT_CURRENCY)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No " + DEFAULT_CURRENCY + " wallet found for user " + authenticatedUserId));

        User systemUser = userRepository.findByEmail(SYSTEM_FUNDING_EMAIL)
                .orElseThrow(() -> new IllegalStateException("System funding user not configured"));

        Wallet systemWallet = walletRepository.findByUserIdAndCurrency(systemUser.getId(), DEFAULT_CURRENCY)
                .orElseThrow(() -> new IllegalStateException("System funding wallet not configured"));

        return transferService.transfer(
                new TransferRequest(systemWallet.getId(), userWallet.getId(), amountPaise),
                idempotencyKey,
                systemUser.getId(),
                true
        );
    }

    @Transactional(readOnly = true)
    public WalletResponse getWalletById(Long id, Long authenticatedUserId, boolean isAdmin) {
        Wallet wallet = walletRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Wallet not found with id: " + id));
        if (!isAdmin && !wallet.getUser().getId().equals(authenticatedUserId)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "You do not have permission to access wallet " + id);
        }
        return toResponse(wallet);
    }

    private WalletResponse toResponse(Wallet wallet) {
        return new WalletResponse(
                wallet.getId(),
                wallet.getUser().getId(),
                wallet.getCurrency(),
                wallet.getBalancePaise(),
                wallet.getCreatedAt(),
                wallet.getUpdatedAt()
        );
    }
}
