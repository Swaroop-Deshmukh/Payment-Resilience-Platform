package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TopUpRequest;
import com.paymentplatform.service.ReconciliationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class DemoTopUpIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ReconciliationService reconciliationService;

    private String registerAndLogin(String name, String email, String password) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(name, email, password))))
                .andExpect(status().isCreated());

        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @Test
    void topUpSuccessIdempotencyValidationAndReconciliation() throws Exception {
        String email = "topup-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String token = registerAndLogin("TopUp User", email, "StrongPass123!");

        mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated());

        // Unauthenticated -> 401
        mockMvc.perform(post("/api/wallets/me/top-up")
                        .header("Idempotency-Key", "unauth-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TopUpRequest(100_000L))))
                .andExpect(status().isUnauthorized());

        // Zero/negative amount -> 400
        mockMvc.perform(post("/api/wallets/me/top-up")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", "zero-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TopUpRequest(0L))))
                .andExpect(status().isBadRequest());

        // Successful top-up of ₹1,000 (100_000 paise)
        String idemKey = "topup-" + UUID.randomUUID();
        MvcResult r1 = mockMvc.perform(post("/api/wallets/me/top-up")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", idemKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TopUpRequest(100_000L))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andReturn();
        String ref1 = objectMapper.readTree(r1.getResponse().getContentAsString()).get("transactionReference").asText();

        // Duplicate idempotency key -> same transaction, no double credit
        MvcResult r2 = mockMvc.perform(post("/api/wallets/me/top-up")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", idemKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TopUpRequest(100_000L))))
                .andExpect(status().isCreated())
                .andReturn();
        String ref2 = objectMapper.readTree(r2.getResponse().getContentAsString()).get("transactionReference").asText();
        assertThat(ref2).isEqualTo(ref1);

        mockMvc.perform(get("/api/wallets/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balancePaise").value(100_000L));

        // Reconciliation: completed transactions have valid DEBIT + CREDIT entries
        var recon = reconciliationService.runAndRecordReconciliation();
        assertThat(recon.invalidCompletedTransactionsCount()).isEqualTo(0L);
    }

    @Test
    void concurrentTopUpsCreditCorrectly() throws Exception {
        String email = "conctop-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String token = registerAndLogin("Conc TopUp", email, "StrongPass123!");

        mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated());

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> task = () -> {
                ready.countDown();
                start.await();
                try {
                    return mockMvc.perform(post("/api/wallets/me/top-up")
                                    .header("Authorization", "Bearer " + token)
                                    .header("Idempotency-Key", "conc-" + UUID.randomUUID())
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(new TopUpRequest(50_000L))))
                            .andReturn().getResponse().getStatus();
                } catch (Exception ex) {
                    return 409;
                }
            };
            Future<Integer> f1 = pool.submit(task);
            Future<Integer> f2 = pool.submit(task);
            ready.await();
            start.countDown();
            int s1 = f1.get();
            int s2 = f2.get();
            long expectedBalance = ((s1 == 201 ? 1L : 0L) + (s2 == 201 ? 1L : 0L)) * 50_000L;
            assertThat(expectedBalance).isGreaterThanOrEqualTo(50_000L);

            mockMvc.perform(get("/api/wallets/me").header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.balancePaise").value(expectedBalance));
        }
    }
}
