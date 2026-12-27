package com.paymentplatform.integration;

import com.paymentplatform.dto.TransferRequest;
import com.paymentplatform.dto.TransferResponse;
import com.paymentplatform.entity.LedgerEntry;
import com.paymentplatform.entity.User;
import com.paymentplatform.entity.Wallet;
import com.paymentplatform.exception.DuplicateResourceException;
import com.paymentplatform.exception.InsufficientBalanceException;
import com.paymentplatform.exception.InvalidTransferException;
import com.paymentplatform.exception.ResourceNotFoundException;
import com.paymentplatform.repository.IdempotencyRecordRepository;
import com.paymentplatform.repository.LedgerEntryRepository;
import com.paymentplatform.repository.TransactionRepository;
import com.paymentplatform.repository.UserRepository;
import com.paymentplatform.repository.WalletRepository;
import com.paymentplatform.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;

@SpringBootTest
@Testcontainers
class TransferIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private TransferService transferService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @MockitoSpyBean
    private LedgerEntryRepository ledgerEntryRepository;

    @Autowired
    private IdempotencyRecordRepository idempotencyRecordRepository;

    private Wallet createUserAndWallet(long initialBalancePaise) {
        String uid = UUID.randomUUID().toString().substring(0, 8);
        User user = new User();
        user.setFullName("Test User " + uid);
        user.setEmail("test-" + uid + "@example.com");
        user = userRepository.save(user);

        Wallet wallet = new Wallet();
        wallet.setUser(user);
        wallet.setCurrency("INR");
        wallet.setBalancePaise(initialBalancePaise);
        return walletRepository.save(wallet);
    }

    @Test
    void successfulTransferDebitsCreditsAndCreatesTwoLedgerEntries() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);

        TransferResponse res = transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 150_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false);

        assertThat(res.status()).isEqualTo("COMPLETED");
        assertThat(res.amountPaise()).isEqualTo(150_000L);

        Wallet updatedSrc = walletRepository.findById(src.getId()).orElseThrow();
        Wallet updatedDst = walletRepository.findById(dst.getId()).orElseThrow();
        assertThat(updatedSrc.getBalancePaise()).isEqualTo(350_000L);
        assertThat(updatedDst.getBalancePaise()).isEqualTo(250_000L);

        var tx = transactionRepository.findByTransactionReference(res.transactionReference()).orElseThrow();
        List<LedgerEntry> entries = ledgerEntryRepository.findByTransactionId(tx.getId());
        assertThat(entries).hasSize(2);
        assertThat(entries).extracting(LedgerEntry::getEntryType).containsExactlyInAnyOrder("DEBIT", "CREDIT");
    }

    @Test
    void insufficientBalanceRollsBack() {
        Wallet src = createUserAndWallet(10_000L);
        Wallet dst = createUserAndWallet(50_000L);

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 50_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false))
                .isInstanceOf(InsufficientBalanceException.class);

        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(10_000L);
        assertThat(walletRepository.findById(dst.getId()).orElseThrow().getBalancePaise()).isEqualTo(50_000L);
    }

    @Test
    void sameWalletAndMissingWalletRejected() {
        Wallet src = createUserAndWallet(100_000L);

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), src.getId(), 1_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false))
                .isInstanceOf(InvalidTransferException.class);

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), 999_999_999L, 1_000L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void idempotencySameKeySamePayloadAndDifferentPayload() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(0L);
        String key = "idem-" + UUID.randomUUID();

        TransferResponse first = transferService.transfer(new TransferRequest(src.getId(), dst.getId(), 100_000L), key, src.getUser().getId(), false);
        TransferResponse replay = transferService.transfer(new TransferRequest(src.getId(), dst.getId(), 100_000L), key, src.getUser().getId(), false);

        assertThat(replay.transactionReference()).isEqualTo(first.transactionReference());
        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(400_000L);

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 200_000L), key, src.getUser().getId(), false))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void destinationOverflowRejected() {
        Wallet src = createUserAndWallet(100L);
        Wallet dst = createUserAndWallet(Long.MAX_VALUE - 50L);

        assertThatThrownBy(() -> transferService.transfer(
                new TransferRequest(src.getId(), dst.getId(), 100L),
                "idem-" + UUID.randomUUID(), src.getUser().getId(), false))
                .isInstanceOf(InvalidTransferException.class);

        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(100L);
    }

    @Test
    void concurrentOppositeDirectionTransfersDoNotDeadlock() throws Exception {
        Wallet a = createUserAndWallet(1_000_000L);
        Wallet b = createUserAndWallet(1_000_000L);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<TransferResponse> t1 = () -> transferService.transfer(
                    new TransferRequest(a.getId(), b.getId(), 100_000L), "idem-" + UUID.randomUUID(), a.getUser().getId(), false);
            Callable<TransferResponse> t2 = () -> transferService.transfer(
                    new TransferRequest(b.getId(), a.getId(), 50_000L), "idem-" + UUID.randomUUID(), b.getUser().getId(), false);

            Future<TransferResponse> f1 = pool.submit(t1);
            Future<TransferResponse> f2 = pool.submit(t2);
            f1.get();
            f2.get();
        }

        assertThat(walletRepository.findById(a.getId()).orElseThrow().getBalancePaise()).isEqualTo(950_000L);
        assertThat(walletRepository.findById(b.getId()).orElseThrow().getBalancePaise()).isEqualTo(1_050_000L);
    }

    @Test
    void concurrentDuplicateRequestsReturnSameTransactionAndDebitOnce() throws Exception {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);
        String key = "idem-concurrent-" + UUID.randomUUID();
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<TransferResponse> task = () -> {
                ready.countDown();
                start.await();
                return transferService.transfer(new TransferRequest(src.getId(), dst.getId(), 150_000L), key, src.getUser().getId(), false);
            };
            Future<TransferResponse> f1 = pool.submit(task);
            Future<TransferResponse> f2 = pool.submit(task);
            ready.await();
            start.countDown();

            TransferResponse r1 = f1.get();
            TransferResponse r2 = f2.get();
            assertThat(r1.transactionReference()).isEqualTo(r2.transactionReference());

            var tx = transactionRepository.findByTransactionReference(r1.transactionReference()).orElseThrow();
            assertThat(ledgerEntryRepository.findByTransactionId(tx.getId())).hasSize(2);
        }

        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(350_000L);
        assertThat(walletRepository.findById(dst.getId()).orElseThrow().getBalancePaise()).isEqualTo(250_000L);
    }

    @Test
    void concurrentWithdrawalsNeverOverdraw() throws Exception {
        Wallet src = createUserAndWallet(1_000_000L);
        Wallet dst = createUserAndWallet(0L);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger(0);
        AtomicInteger failures = new AtomicInteger(0);

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<Void> task = () -> {
                ready.countDown();
                start.await();
                try {
                    transferService.transfer(
                            new TransferRequest(src.getId(), dst.getId(), 600_000L),
                            "idem-" + UUID.randomUUID(), src.getUser().getId(), false);
                    successes.incrementAndGet();
                } catch (InsufficientBalanceException ex) {
                    failures.incrementAndGet();
                }
                return null;
            };
            Future<Void> f1 = pool.submit(task);
            Future<Void> f2 = pool.submit(task);
            ready.await();
            start.countDown();
            f1.get();
            f2.get();
        }

        assertThat(successes.get()).isEqualTo(1);
        assertThat(failures.get()).isEqualTo(1);
        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(400_000L);
        assertThat(walletRepository.findById(dst.getId()).orElseThrow().getBalancePaise()).isEqualTo(600_000L);
        assertThat(ledgerEntryRepository.findByWalletId(src.getId())).hasSize(1);
    }

    @Test
    void databaseRollbackWhenSecondLedgerEntryFails() {
        Wallet src = createUserAndWallet(500_000L);
        Wallet dst = createUserAndWallet(100_000L);
        String key = "idem-rollback-" + UUID.randomUUID();
        doThrow(new RuntimeException("Simulated ledger entry failure"))
                .when(ledgerEntryRepository).save(any(LedgerEntry.class));

        try {
            assertThatThrownBy(() -> transferService.transfer(
                    new TransferRequest(src.getId(), dst.getId(), 150_000L), key, src.getUser().getId(), false))
                    .isInstanceOf(RuntimeException.class)
                    .hasMessageContaining("Simulated ledger entry failure");
        } finally {
            reset(ledgerEntryRepository);
        }

        assertThat(walletRepository.findById(src.getId()).orElseThrow().getBalancePaise()).isEqualTo(500_000L);
        assertThat(walletRepository.findById(dst.getId()).orElseThrow().getBalancePaise()).isEqualTo(100_000L);
        assertThat(ledgerEntryRepository.findByWalletId(src.getId())).isEmpty();
        assertThat(ledgerEntryRepository.findByWalletId(dst.getId())).isEmpty();
        assertThat(idempotencyRecordRepository.findByUserIdAndIdempotencyKey(src.getUser().getId(), key)).isEmpty();
    }
}
