package com.paymentplatform.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.InsufficientBalanceException;
import com.paymentplatform.security.AuthenticatedUser;
import com.paymentplatform.security.JwtService;
import com.paymentplatform.service.TransferService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.OffsetDateTime;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TransferController.class)
@AutoConfigureMockMvc(addFilters = false)
class TransferControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private TransferService transferService;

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
    void transferReturnsCreated() throws Exception {
        OffsetDateTime now = OffsetDateTime.now();
        TransferResponse response = new TransferResponse(
                "TXN-123", 1L, 2L, 150000L, "INR", "COMPLETED", now, now);
        when(transferService.transfer(any(TransferRequest.class), eq("key-1"), eq(1L), eq(false)))
                .thenReturn(response);

        TransferRequest request = new TransferRequest(1L, 2L, 150000L);

        mockMvc.perform(post("/api/transfers")
                        .header("Idempotency-Key", "key-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.transactionReference").value("TXN-123"))
                .andExpect(jsonPath("$.amountPaise").value(150000L))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
    }

    @Test
    void transferReturns422OnInsufficientBalance() throws Exception {
        when(transferService.transfer(any(TransferRequest.class), eq("key-2"), eq(1L), eq(false)))
                .thenThrow(new InsufficientBalanceException("Insufficient balance in source wallet 1"));

        TransferRequest request = new TransferRequest(1L, 2L, 150000L);

        mockMvc.perform(post("/api/transfers")
                        .header("Idempotency-Key", "key-2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.status").value(422));
    }

    @Test
    void transferReturns409OnIdempotencyConflict() throws Exception {
        when(transferService.transfer(any(TransferRequest.class), eq("key-3"), eq(1L), eq(false)))
                .thenThrow(new DuplicateResourceException("Idempotency-Key already used with a different request payload"));

        TransferRequest request = new TransferRequest(1L, 2L, 200000L);

        mockMvc.perform(post("/api/transfers")
                        .header("Idempotency-Key", "key-3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }
}
