package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.BeneficiaryRequest;
import com.paymentplatform.dto.ChangePasswordRequest;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TopUpRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.entity.User;
import com.paymentplatform.repository.UserRepository;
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

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ProductUpgradeIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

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
    void beneficiariesNotificationsCsvStatementPasswordChangeAndAdminAuditLogs() throws Exception {
        String aliceEmail = "up-alice-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String bobEmail = "up-bob-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String adminEmail = "up-admin-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";

        String aliceToken = registerAndLogin("Alice", aliceEmail, "StrongPass123!");
        String bobToken = registerAndLogin("Bob", bobEmail, "StrongPass123!");
        registerAndLogin("Admin", adminEmail, "StrongPass123!");
        User admin = userRepository.findByEmail(adminEmail).orElseThrow();
        admin.setRole("ADMIN");
        userRepository.save(admin);
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(adminEmail, "StrongPass123!"))))
                .andExpect(status().isOk()).andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString())
                .get("accessToken").asText();

        long aliceWallet = objectMapper.readTree(mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        long bobWallet = objectMapper.readTree(mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();

        // Top up Alice
        mockMvc.perform(post("/api/wallets/me/top-up")
                        .header("Authorization", "Bearer " + aliceToken)
                        .header("Idempotency-Key", "up-topup-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TopUpRequest(200_000L))))
                .andExpect(status().isCreated());

        // Alice saves Bob as beneficiary
        long benId = objectMapper.readTree(mockMvc.perform(post("/api/beneficiaries")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BeneficiaryRequest(bobWallet, "Bob"))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();

        // Bob cannot delete Alice's beneficiary -> 403
        mockMvc.perform(delete("/api/beneficiaries/" + benId)
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        // Alice transfers to Bob
        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + aliceToken)
                        .header("Idempotency-Key", "up-tx-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(aliceWallet, bobWallet, 50_000L))))
                .andExpect(status().isCreated());

        // Both Alice and Bob receive notifications
        mockMvc.perform(get("/api/notifications").header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].type").value("INCOMING_TRANSFER"));

        // Alice exports CSV statement
        mockMvc.perform(get("/api/transactions/me/statement").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("Reference,SourceWallet,DestinationWallet")));

        // Alice changes password
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ChangePasswordRequest("StrongPass123!", "NewPass456!"))))
                .andExpect(status().isNoContent());

        // Admin triggers reconciliation and checks audit logs
        mockMvc.perform(post("/api/admin/recovery/reconciliation/run")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].action").value("RECONCILIATION_RUN"));
    }
}
