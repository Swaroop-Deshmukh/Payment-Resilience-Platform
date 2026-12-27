package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.Transaction;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.TransactionRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class AdminReadApiIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private LedgerEntryRepository ledgerEntryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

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
    void adminEndpointsEnforce401And403AndReturnMetricsAndLists() throws Exception {
        long usersBefore = userRepository.count();
        long walletsBefore = walletRepository.count();

        String userEmail = "user-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String adminEmail = "admin-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";

        String userToken = registerAndLogin("Regular User", userEmail, "StrongPass123!");
        registerAndLogin("Admin User", adminEmail, "StrongPass123!");
        User admin = userRepository.findByEmail(adminEmail).orElseThrow();
        admin.setRole("ADMIN");
        userRepository.save(admin);

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(adminEmail, "StrongPass123!"))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString())
                .get("accessToken").asText();

        String[] endpoints = {
                "/api/admin/metrics",
                "/api/admin/users",
                "/api/admin/transactions",
                "/api/admin/outbox",
                "/api/admin/reconciliation"
        };

        for (String ep : endpoints) {
            mockMvc.perform(get(ep)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(ep).header("Authorization", "Bearer " + userToken))
                    .andExpect(status().isForbidden());
        }

        // Create wallets and perform a transfer
        MvcResult w1Res = mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isCreated()).andReturn();
        long w1 = objectMapper.readTree(w1Res.getResponse().getContentAsString()).get("id").asLong();

        MvcResult w2Res = mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated()).andReturn();
        long w2 = objectMapper.readTree(w2Res.getResponse().getContentAsString()).get("id").asLong();

        Wallet wallet1 = walletRepository.findById(w1).orElseThrow();
        wallet1.setBalancePaise(200_000L);
        walletRepository.save(wallet1);

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + userToken)
                        .header("Idempotency-Key", "adm-tx-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(w1, w2, 50_000L))))
                .andExpect(status().isCreated());

        // Metrics
        mockMvc.perform(get("/api/admin/metrics").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(usersBefore + 2))
                .andExpect(jsonPath("$.totalWallets").value(walletsBefore + 2))
                .andExpect(jsonPath("$.totalVolumePaise").value(org.hamcrest.Matchers.greaterThanOrEqualTo(50_000)))
                .andExpect(jsonPath("$.completedCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.pendingOutboxCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // Users search & passwordHash never exposed
        mockMvc.perform(get("/api/admin/users?query=Regular&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].email").value(userEmail))
                .andExpect(jsonPath("$.content[0].passwordHash").doesNotExist());

        // Transactions filter
        mockMvc.perform(get("/api/admin/transactions?status=COMPLETED&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // Outbox filter (no claimToken or payload exposed)
        mockMvc.perform(get("/api/admin/outbox?status=PENDING&page=0&size=10")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.content[0].claimToken").doesNotExist())
                .andExpect(jsonPath("$.content[0].payload").doesNotExist());

        // Reconciliation detects wallet1's seeded 200_000L without a matching ledger credit (read-only)
        mockMvc.perform(get("/api/admin/reconciliation").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalDebitsPaise").value(org.hamcrest.Matchers.greaterThanOrEqualTo(50_000)))
                .andExpect(jsonPath("$.totalCreditsPaise").value(org.hamcrest.Matchers.greaterThanOrEqualTo(50_000)))
                .andExpect(jsonPath("$.mismatchedWalletsCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // Verify reconciliation did not modify wallet1's balance
        assertThat(walletRepository.findById(w1).orElseThrow().getBalancePaise()).isEqualTo(150_000L);

        // Invalid status query parameters -> 400 Bad Request
        mockMvc.perform(get("/api/admin/transactions?status=BOGUS")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/outbox?status=BOGUS")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void reconciliationDetectsCorruptedAndMissingLedgerEntries() throws Exception {
        String userEmail = "recon-u-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String adminEmail = "recon-a-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";

        String userToken = registerAndLogin("Recon User", userEmail, "StrongPass123!");
        registerAndLogin("Recon Admin", adminEmail, "StrongPass123!");
        User admin = userRepository.findByEmail(adminEmail).orElseThrow();
        admin.setRole("ADMIN");
        userRepository.save(admin);

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(adminEmail, "StrongPass123!"))))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString())
                .get("accessToken").asText();

        long w1 = objectMapper.readTree(mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        long w2 = objectMapper.readTree(mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();

        Wallet wallet1 = walletRepository.findById(w1).orElseThrow();
        wallet1.setBalancePaise(100_000L);
        walletRepository.save(wallet1);

        MvcResult txRes = mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + userToken)
                        .header("Idempotency-Key", "recon-tx-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(w1, w2, 40_000L))))
                .andExpect(status().isCreated()).andReturn();
        String txRef = objectMapper.readTree(txRes.getResponse().getContentAsString())
                .get("transactionReference").asText();
        Transaction tx = transactionRepository.findByTransactionReference(txRef).orElseThrow();
        LedgerEntry entry = ledgerEntryRepository.findByTransactionId(tx.getId()).get(0);

        // 1. Corrupt amount_paise on one ledger entry
        jdbcTemplate.update("UPDATE ledger_entries SET amount_paise = amount_paise + 1 WHERE id = ?", entry.getId());
        mockMvc.perform(get("/api/admin/reconciliation").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invalidCompletedTransactionsCount").value(1));

        // 2. Delete one ledger entry
        jdbcTemplate.update("DELETE FROM ledger_entries WHERE id = ?", entry.getId());
        mockMvc.perform(get("/api/admin/reconciliation").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invalidCompletedTransactionsCount").value(1));
    }
}
