package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.repository.WalletRepository;
import com.paymentplatform.security.JwtService;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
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

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class SecurityAndAuthIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private JwtService jwtService;

    private String registerAndLogin(String name, String email, String password) throws Exception {
        RegisterRequest reg = new RegisterRequest(name, email, password);
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        LoginRequest login = new LoginRequest(email, password);
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(login)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.role").value("USER"))
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }

    @Test
    void registrationDuplicateLoginInvalidPasswordAndMe() throws Exception {
        String email = "alice-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String token = registerAndLogin("Alice", email, "StrongPass123!");

        // Duplicate registration -> 409
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest("Alice", email, "StrongPass123!"))))
                .andExpect(status().isConflict());

        // Invalid password -> 401
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, "WrongPass!"))))
                .andExpect(status().isUnauthorized());

        // /api/auth/me with valid token -> 200
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email));
    }

    @Test
    void missingInvalidAndExpiredJwtReturn401() throws Exception {
        // Missing Authorization header -> 401
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());

        // Invalid JWT -> 401
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized());

        // Expired JWT -> 401
        String expired = Jwts.builder()
                .subject("expired@example.com")
                .claim("userId", 1L)
                .claim("role", "USER")
                .expiration(new Date(System.currentTimeMillis() - 10_000))
                .signWith(Keys.hmacShaKeyFor(
                        "test-jwt-secret-key-at-least-32-bytes-long-for-hs256".getBytes(StandardCharsets.UTF_8)),
                        Jwts.SIG.HS256)
                .compact();

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + expired))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void walletOwnershipAndAuthorizedTransferEnforced() throws Exception {
        String aliceEmail = "alice-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String bobEmail = "bob-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String aliceToken = registerAndLogin("Alice", aliceEmail, "StrongPass123!");
        String bobToken = registerAndLogin("Bob", bobEmail, "StrongPass123!");

        // Alice creates her wallet
        MvcResult aliceWalletRes = mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isCreated())
                .andReturn();
        long aliceWalletId = objectMapper.readTree(aliceWalletRes.getResponse().getContentAsString()).get("id").asLong();

        // Bob creates his wallet
        MvcResult bobWalletRes = mockMvc.perform(post("/api/wallets")
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isCreated())
                .andReturn();
        long bobWalletId = objectMapper.readTree(bobWalletRes.getResponse().getContentAsString()).get("id").asLong();

        // Fund Alice's wallet in DB for test
        Wallet aliceWallet = walletRepository.findById(aliceWalletId).orElseThrow();
        aliceWallet.setBalancePaise(500_000L);
        walletRepository.save(aliceWallet);

        // Bob cannot read Alice's wallet -> 403
        mockMvc.perform(get("/api/wallets/" + aliceWalletId)
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());

        // Bob cannot transfer from Alice's wallet -> 403
        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + bobToken)
                        .header("Idempotency-Key", "bob-steal-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(aliceWalletId, bobWalletId, 100_000L))))
                .andExpect(status().isForbidden());

        // Alice can read her wallet -> 200
        mockMvc.perform(get("/api/wallets/" + aliceWalletId)
                        .header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balancePaise").value(500_000L));

        // Alice can transfer from her wallet to Bob -> 201
        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", "Bearer " + aliceToken)
                        .header("Idempotency-Key", "alice-pay-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new TransferRequest(aliceWalletId, bobWalletId, 150_000L))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        assertThat(walletRepository.findById(aliceWalletId).orElseThrow().getBalancePaise()).isEqualTo(350_000L);
        assertThat(walletRepository.findById(bobWalletId).orElseThrow().getBalancePaise()).isEqualTo(150_000L);
    }
}
