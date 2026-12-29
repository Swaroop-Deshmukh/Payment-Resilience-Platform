package com.paymentplatform.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.LoginRequest;
import com.paymentplatform.dto.RegisterRequest;
import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.repository.ConsumerDeadLetterRepository;
import com.paymentplatform.repository.OutboxEventRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import com.paymentplatform.service.OutboxBatchService;
import com.paymentplatform.service.PaymentEventConsumer;
import com.paymentplatform.service.TransferService;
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

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class Phase8ResilienceIntegrationTest {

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
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private OutboxBatchService outboxBatchService;

    @Autowired
    private TransferService transferService;

    @Autowired
    private PaymentEventConsumer paymentEventConsumer;

    @Autowired
    private ConsumerDeadLetterRepository consumerDeadLetterRepository;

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
    void outboxBackoffDeadLetterAndAdminRequeue() throws Exception {
        String userEmail = "p8-u-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String adminEmail = "p8-a-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        String userToken = registerAndLogin("P8 User", userEmail, "StrongPass123!");
        registerAndLogin("P8 Admin", adminEmail, "StrongPass123!");
        User admin = userRepository.findByEmail(adminEmail).orElseThrow();
        admin.setRole("ADMIN");
        userRepository.save(admin);

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(adminEmail, "StrongPass123!"))))
                .andExpect(status().isOk()).andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString())
                .get("accessToken").asText();

        User user = userRepository.findByEmail(userEmail).orElseThrow();
        Wallet w1 = new Wallet();
        w1.setUser(user);
        w1.setCurrency("INR");
        w1.setBalancePaise(500_000L);
        w1 = walletRepository.save(w1);

        Wallet w2 = new Wallet();
        w2.setUser(admin);
        w2.setCurrency("INR");
        w2.setBalancePaise(0L);
        w2 = walletRepository.save(w2);

        TransferResponse tx = transferService.transfer(
                new TransferRequest(w1.getId(), w2.getId(), 100_000L),
                "p8-idem-" + UUID.randomUUID(), user.getId(), false);

        OutboxEvent event = outboxEventRepository.findByAggregateId(tx.transactionReference()).orElseThrow();
        var claimed1 = outboxBatchService.fetchPendingBatch(10, Duration.ofSeconds(120));
        OutboxEvent claimedEvent = claimed1.stream().filter(e -> e.getId().equals(event.getId())).findFirst().orElseThrow();

        // First failure -> PENDING with nextRetryAt and retryCount = 1
        assertThat(outboxBatchService.releaseForRetryOrDeadLetter(
                claimedEvent.getId(), claimedEvent.getClaimToken(), "Broker timeout", 2, 5000L, 60000L)).isTrue();
        OutboxEvent after1 = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(after1.getStatus()).isEqualTo("PENDING");
        assertThat(after1.getRetryCount()).isEqualTo(1);
        assertThat(after1.getNextRetryAt()).isNotNull();
        assertThat(after1.getLastError()).contains("Broker timeout");

        // Second failure (maxRetries = 2) -> DEAD_LETTER
        after1.setNextRetryAt(null);
        outboxEventRepository.save(after1);
        var claimed2 = outboxBatchService.fetchPendingBatch(10, Duration.ofSeconds(120));
        OutboxEvent claimedEvent2 = claimed2.stream().filter(e -> e.getId().equals(event.getId())).findFirst().orElseThrow();
        assertThat(outboxBatchService.releaseForRetryOrDeadLetter(
                claimedEvent2.getId(), claimedEvent2.getClaimToken(), "Broker down", 2, 5000L, 60000L)).isTrue();
        OutboxEvent dead = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(dead.getStatus()).isEqualTo("DEAD_LETTER");

        // Security: 401 unauthenticated, 403 USER, 200 ADMIN
        mockMvc.perform(get("/api/admin/recovery/outbox/failed")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/recovery/outbox/failed").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/recovery/outbox/failed").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("DEAD_LETTER"));

        // Requeue dead-lettered event
        mockMvc.perform(post("/api/admin/recovery/outbox/" + event.getId() + "/retry")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.retryCount").value(0));

        // Reconciliation run & mismatch persistence
        MvcResult reconRes = mockMvc.perform(post("/api/admin/recovery/reconciliation/run")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mismatchedWalletsCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andReturn();
        long runId = objectMapper.readTree(reconRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/admin/recovery/reconciliation/runs/" + runId + "/mismatches")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].mismatchType").value("WALLET_BALANCE_MISMATCH"));
    }

    @Test
    void malformedConsumerEventGoesToConsumerDeadLetters() {
        long before = consumerDeadLetterRepository.count();
        paymentEventConsumer.handlePaymentEvent("{not-valid-json");
        assertThat(consumerDeadLetterRepository.count()).isEqualTo(before + 1);
    }

    @Test
    void adminCanReplayValidConsumerDeadLetterOnceWithAuditTrail() throws Exception {
        String adminEmail = "dlq-a-" + UUID.randomUUID().toString().substring(0, 6) + "@example.com";
        registerAndLogin("DLQ Admin", adminEmail, "StrongPass123!");
        User admin = userRepository.findByEmail(adminEmail).orElseThrow();
        admin.setRole("ADMIN");
        userRepository.save(admin);

        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(adminEmail, "StrongPass123!"))))
                .andExpect(status().isOk()).andReturn();
        String adminToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString())
                .get("accessToken").asText();

        String eventId = UUID.randomUUID().toString();
        var dlq = new com.paymentplatform.entity.ConsumerDeadLetter();
        dlq.setEventId(eventId);
        dlq.setTopic("payment-events");
        dlq.setPayload("""
                {"eventId":"%s","eventType":"PAYMENT_COMPLETED","transactionReference":"TXN-REPLAY-1","sourceWalletId":1,"destinationWalletId":2,"amountPaise":1000,"currency":"INR"}
                """.formatted(eventId));
        dlq.setErrorMessage("Transient failure");
        dlq = consumerDeadLetterRepository.save(dlq);

        mockMvc.perform(post("/api/admin/recovery/consumer-dead-letters/" + dlq.getId() + "/replay")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REPLAYED"))
                .andExpect(jsonPath("$.replayAttempts").value(1))
                .andExpect(jsonPath("$.replayedBy").value(adminEmail));

        // Duplicate replay -> 409 Conflict
        mockMvc.perform(post("/api/admin/recovery/consumer-dead-letters/" + dlq.getId() + "/replay")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isConflict());
    }
}
