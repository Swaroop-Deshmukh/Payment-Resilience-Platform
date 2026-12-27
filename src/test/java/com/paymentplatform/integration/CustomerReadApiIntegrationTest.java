package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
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

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class CustomerReadApiIntegrationTest {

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

    private long createWallet(String token) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    @Test
    void walletMeReturnsWalletOr404WhenMissingAndProfileIncludesRole() throws Exception {
        String email = "cust-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String token = registerAndLogin("Customer", email, "StrongPass123!");

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER"));

        // No wallet yet -> 404
        mockMvc.perform(get("/api/wallets/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());

        long walletId = createWallet(token);

        mockMvc.perform(get("/api/wallets/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(walletId))
                .andExpect(jsonPath("$.currency").value("INR"));
    }

    @Test
    void transactionsMePaginationSortingAndDetailAuthorization() throws Exception {
        String aliceEmail = "alice-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String bobEmail = "bob-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String charlieEmail = "charlie-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String adminEmail = "admin-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";

        String aliceToken = registerAndLogin("Alice", aliceEmail, "StrongPass123!");
        String bobToken = registerAndLogin("Bob", bobEmail, "StrongPass123!");
        String charlieToken = registerAndLogin("Charlie", charlieEmail, "StrongPass123!");

        // Promote admin user and re-login to get ADMIN JWT
        registerAndLogin("Admin", adminEmail, "StrongPass123!");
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

        long aliceWalletId = createWallet(aliceToken);
        long bobWalletId = createWallet(bobToken);

        Wallet aliceWallet = walletRepository.findById(aliceWalletId).orElseThrow();
        aliceWallet.setBalancePaise(500_000L);
        walletRepository.save(aliceWallet);

        // Two transfers from Alice to Bob
        MvcResult tx1Res = mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + aliceToken)
                        .header("Idempotency-Key", "tx1-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(aliceWalletId, bobWalletId, 100_000L))))
                .andExpect(status().isCreated())
                .andReturn();
        String tx1Ref = objectMapper.readTree(tx1Res.getResponse().getContentAsString())
                .get("transactionReference").asText();

        MvcResult tx2Res = mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + aliceToken)
                        .header("Idempotency-Key", "tx2-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(aliceWalletId, bobWalletId, 50_000L))))
                .andExpect(status().isCreated())
                .andReturn();
        String tx2Ref = objectMapper.readTree(tx2Res.getResponse().getContentAsString())
                .get("transactionReference").asText();

        // Pagination & newest-first sorting for Alice (outgoing)
        mockMvc.perform(get("/api/transactions/me?page=0&size=1")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].transactionReference").value(tx2Ref))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2));

        // Bob (incoming) sees both transactions
        mockMvc.perform(get("/api/transactions/me?page=0&size=10")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)));

        // Unrelated user Charlie cannot view tx1 -> 403
        mockMvc.perform(get("/api/transactions/" + tx1Ref)
                        .header("Authorization", "Bearer " + charlieToken))
                .andExpect(status().isForbidden());

        // Unknown reference -> 404
        mockMvc.perform(get("/api/transactions/TXN-DOES-NOT-EXIST")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isNotFound());

        // Alice (owner) views tx1 detail with 2 consistent ledger entries
        mockMvc.perform(get("/api/transactions/" + tx1Ref)
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.transactionReference").value(tx1Ref))
                .andExpect(jsonPath("$.ledgerEntries", hasSize(2)))
                .andExpect(jsonPath("$.ledgerEntries[*].entryType", containsInAnyOrder("DEBIT", "CREDIT")))
                .andExpect(jsonPath("$.ledgerEntries[0].amountPaise").value(100_000L));

        // ADMIN can view tx1 detail -> 200
        mockMvc.perform(get("/api/transactions/" + tx1Ref)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ledgerEntries", hasSize(2)));
    }
}
