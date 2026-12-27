package com.paymentplatform.controller;

import com.paymentplatform.dto.WalletResponse;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.security.JwtService;
import com.paymentplatform.service.WalletService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(WalletController.class)
@AutoConfigureMockMvc(addFilters = false)
class WalletControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private WalletService walletService;

    @MockitoBean
    private JwtService jwtService;

    @BeforeEach
    void setUpAuth() {
        AuthenticatedUser principal = new AuthenticatedUser(1L, "aarav@example.com", "USER");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void clearAuth() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void createWalletReturnsCreated() throws Exception {
        OffsetDateTime now = OffsetDateTime.now();
        WalletResponse response = new WalletResponse(10L, 1L, "INR", 0L, now, now);
        when(walletService.createWallet(1L)).thenReturn(response);

        mockMvc.perform(post("/api/wallets"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10L))
                .andExpect(jsonPath("$.userId").value(1L))
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.balancePaise").value(0L));
    }

    @Test
    void createWalletRejectsDuplicateWallet() throws Exception {
        when(walletService.createWallet(1L))
                .thenThrow(new DuplicateResourceException("User 1 already has an INR wallet"));

        mockMvc.perform(post("/api/wallets"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message").value("User 1 already has an INR wallet"));
    }

    @Test
    void getWalletReturnsOk() throws Exception {
        OffsetDateTime now = OffsetDateTime.now();
        WalletResponse response = new WalletResponse(10L, 1L, "INR", 150000L, now, now);
        when(walletService.getWalletById(10L, 1L, false)).thenReturn(response);

        mockMvc.perform(get("/api/wallets/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(10L))
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.balancePaise").value(150000L));
    }

    @Test
    void getWalletReturnsNotFoundForUnknownId() throws Exception {
        when(walletService.getWalletById(999L, 1L, false))
                .thenThrow(new ResourceNotFoundException("Wallet not found with id: 999"));

        mockMvc.perform(get("/api/wallets/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.message").value("Wallet not found with id: 999"));
    }
}
