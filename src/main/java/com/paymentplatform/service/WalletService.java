package com.paymentplatform.service;

import com.paymentplatform.dto.CreateWalletRequest;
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

    private final WalletRepository walletRepository;
    private final UserRepository userRepository;

    public WalletService(WalletRepository walletRepository, UserRepository userRepository) {
        this.walletRepository = walletRepository;
        this.userRepository = userRepository;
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
