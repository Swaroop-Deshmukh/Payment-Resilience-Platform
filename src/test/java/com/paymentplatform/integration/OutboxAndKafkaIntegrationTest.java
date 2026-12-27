package com.paymentplatform.integration;

import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.entity.OutboxEvent;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.InsufficientBalanceException;
import com.paymentplatform.repository.OutboxEventRepository;
import com.paymentplatform.repository.ProcessedEventRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import com.paymentplatform.service.OutboxBatchService;
import com.paymentplatform.service.OutboxPublisher;
import com.paymentplatform.service.PaymentEventConsumer;
import com.paymentplatform.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.kafka.config.KafkaListenerEndpointRegistry;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.MessageListenerContainer;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.testcontainers.containers.KafkaContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.reset;

@SpringBootTest
@Testcontainers
@TestPropertySource(properties = {
        "app.outbox.enabled=true",
        "app.outbox.poll-interval-ms=60000",
        "spring.kafka.listener.auto-startup=true"
})
class OutboxAndKafkaIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    @ServiceConnection
    static KafkaContainer kafka = new KafkaContainer(DockerImageName.parse("confluentinc/cp-kafka:7.6.1"));

    @Autowired
    private TransferService transferService;

    @Autowired
    private OutboxPublisher outboxPublisher;

    @Autowired
    private OutboxBatchService outboxBatchService;

    @Autowired
    private PaymentEventConsumer paymentEventConsumer;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private ProcessedEventRepository processedEventRepository;

    @Autowired
    private KafkaListenerEndpointRegistry kafkaListenerEndpointRegistry;

    @MockitoSpyBean
    @SuppressWarnings("rawtypes")
    private KafkaTemplate kafkaTemplate;

    private Wallet createUserAndWallet(long initialBalancePaise) {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        User user = new User();
        user.setFullName("Outbox User " + uid);
        user.setEmail("outbox-" + uid + "@example.com");
        user = userRepository.save(user);

        Wallet wallet = new Wallet();
        wallet.setUser(user);
        wallet.setCurrency("INR");
        wallet.setBalancePaise(initialBalancePaise);
        return walletRepository.save(wallet);
    }

    @Test
    void outboxEventCreatedOnSuccessAndConsumedIdempotently() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 150_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        OutboxEvent event = outboxEventRepository.findByAggregateId(res.transactionReference()).orElseThrow();
        assertThat(event.getEventType()).isEqualTo("PAYMENT_COMPLETED");
        assertThat(event.getStatus()).isEqualTo("PENDING");

        for (MessageListenerContainer container : kafkaListenerEndpointRegistry.getListenerContainers()) {
            await().atMost(Duration.ofSeconds(30)).until(() ->
                    container.getAssignedPartitions() != null && !container.getAssignedPartitions().isEmpty());
        }

        outboxPublisher.publishPendingEvents();

        OutboxEvent published = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(published.getStatus()).isEqualTo("PUBLISHED");
        assertThat(published.getPublishedAt()).isNotNull();

        await().atMost(Duration.ofSeconds(10)).untilAsserted(() ->
                assertThat(processedEventRepository.existsById(event.getEventId())).isTrue());

        // Duplicate delivery is idempotent and does not alter wallet balances
        paymentEventConsumer.handlePaymentEvent(event.getPayload());
        assertThat(processedEventRepository.existsById(event.getEventId())).isTrue();
        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(350_000L);
        assertThat(walletRepository.findById(dst.getId()).orElseThrow().getBalancePaise()).isEqualTo(250_000L);
    }

    @Test
    void noOutboxEventCreatedOnFailedTransfer() {
        Wallet src = createUserAndWallet(10_000L);
        Wallet dst = createUserAndWallet(50_000L);
        long countBefore = outboxEventRepository.count();

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 50_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false))
                .isInstanceOf(InsufficientBalanceException.class);

        assertThat(outboxEventRepository.count()).isEqualTo(countBefore);
    }

    @Test
    void failedPublicationLeavesEventPendingAndRetryable() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 50_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        OutboxEvent event = outboxEventRepository.findByAggregateId(res.transactionReference()).orElseThrow();

        CompletableFuture<?> failedFuture = CompletableFuture.failedFuture(new RuntimeException("Simulated broker down"));
        doReturn(failedFuture).when(kafkaTemplate).send(anyString(), anyString(), anyString());
        try {
            for (MessageListenerContainer container : kafkaListenerEndpointRegistry.getListenerContainers()) {
            await().atMost(Duration.ofSeconds(30)).until(() ->
                    container.getAssignedPartitions() != null && !container.getAssignedPartitions().isEmpty());
        }

        outboxPublisher.publishPendingEvents();
        } finally {
            reset(kafkaTemplate);
        }

        OutboxEvent afterFailure = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(afterFailure.getStatus()).isEqualTo("PENDING");
        assertThat(afterFailure.getRetryCount()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void twoWorkersCannotClaimSameEventSimultaneously() throws Exception {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 25_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        OutboxEvent event = outboxEventRepository.findByAggregateId(res.transactionReference()).orElseThrow();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<List<OutboxEvent>> claimTask = () -> {
                ready.countDown();
                start.await();
                return outboxBatchService.fetchPendingBatch(10, Duration.ofSeconds(120));
            };
            Future<List<OutboxEvent>> f1 = pool.submit(claimTask);
            Future<List<OutboxEvent>> f2 = pool.submit(claimTask);
            ready.await();
            start.countDown();

            long totalClaimsForEvent = f1.get().stream().filter(e -> e.getId().equals(event.getId())).count()
                    + f2.get().stream().filter(e -> e.getId().equals(event.getId())).count();
            assertThat(totalClaimsForEvent).isEqualTo(1);
        }

        OutboxEvent claimed = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(claimed.getStatus()).isEqualTo("PROCESSING");
        assertThat(claimed.getLockedAt()).isNotNull();
        assertThat(claimed.getClaimToken()).isNotNull();
    }

    @Test
    void staleProcessingEventIsRecoveredWhileActiveLeaseIsNot() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res1 = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 10_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);
        TransferResponse res2 = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 10_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        OutboxEvent stale = outboxEventRepository.findByAggregateId(res1.transactionReference()).orElseThrow();
        stale.setStatus("PROCESSING");
        stale.setLockedAt(OffsetDateTime.now().minusMinutes(5));
        stale.setClaimToken("stale-token");
        outboxEventRepository.save(stale);

        OutboxEvent active = outboxEventRepository.findByAggregateId(res2.transactionReference()).orElseThrow();
        active.setStatus("PROCESSING");
        active.setLockedAt(OffsetDateTime.now());
        active.setClaimToken("active-token");
        outboxEventRepository.save(active);

        List<OutboxEvent> claimed = outboxBatchService.fetchPendingBatch(10, Duration.ofSeconds(120));
        assertThat(claimed).extracting(OutboxEvent::getId).contains(stale.getId());
        assertThat(claimed).extracting(OutboxEvent::getId).doesNotContain(active.getId());

        OutboxEvent stillActive = outboxEventRepository.findById(active.getId()).orElseThrow();
        assertThat(stillActive.getStatus()).isEqualTo("PROCESSING");
        assertThat(stillActive.getClaimToken()).isEqualTo("active-token");
    }

    @Test
    void staleWorkerCannotOverwriteNewerWorkerState() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 10_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        OutboxEvent event = outboxEventRepository.findByAggregateId(res.transactionReference()).orElseThrow();
        event.setStatus("PROCESSING");
        event.setLockedAt(OffsetDateTime.now());
        event.setClaimToken("newer-worker-token");
        outboxEventRepository.save(event);

        assertThat(outboxBatchService.markPublished(event.getId(), "stale-worker-token")).isFalse();
        assertThat(outboxBatchService.releaseToPending(event.getId(), "stale-worker-token")).isFalse();

        OutboxEvent unchanged = outboxEventRepository.findById(event.getId()).orElseThrow();
        assertThat(unchanged.getStatus()).isEqualTo("PROCESSING");
        assertThat(unchanged.getClaimToken()).isEqualTo("newer-worker-token");
    }

    @Test
    void concurrentDuplicateConsumerDeliveryIsIdempotent() throws Exception {
        String eventId = UUID.randomUUID().toString();
        String payload = """
                {"eventId":"%s","eventType":"PAYMENT_COMPLETED","transactionReference":"TXN-CONC-1","sourceWalletId":1,"destinationWalletId":2,"amountPaise":1000,"currency":"INR"}
                """.formatted(eventId);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<Void> task = () -> {
                ready.countDown();
                start.await();
                paymentEventConsumer.handlePaymentEvent(payload);
                return null;
            };
            Future<Void> f1 = pool.submit(task);
            Future<Void> f2 = pool.submit(task);
            ready.await();
            start.countDown();
            f1.get();
            f2.get();
        }

        assertThat(processedEventRepository.existsById(eventId)).isTrue();
    }
}
