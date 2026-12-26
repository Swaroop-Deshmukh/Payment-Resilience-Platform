package com.paymentplatform.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.PaymentCompletedEvent;
import com.paymentplatform.repository.ProcessedEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class PaymentEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(PaymentEventConsumer.class);

    private final ObjectMapper objectMapper;
    private final ProcessedEventRepository processedEventRepository;

    public PaymentEventConsumer(ObjectMapper objectMapper, ProcessedEventRepository processedEventRepository) {
        this.objectMapper = objectMapper;
        this.processedEventRepository = processedEventRepository;
    }

    @KafkaListener(
            topics = "${app.kafka.topic.payment-events:payment-events}",
            groupId = "${spring.kafka.consumer.group-id:payment-platform-group}"
    )
    @Transactional
    public void handlePaymentEvent(String payload) {
        PaymentCompletedEvent event;
        try {
            event = objectMapper.readValue(payload, PaymentCompletedEvent.class);
        } catch (Exception ex) {
            log.error("Invalid payment event payload, skipping: {}", ex.getMessage());
            return;
        }

        if (event.eventId() == null || event.eventId().isBlank() || event.transactionReference() == null) {
            log.warn("Received payment event with missing eventId or transactionReference, ignoring");
            return;
        }

        String eventType = event.eventType() != null ? event.eventType() : "PAYMENT_COMPLETED";
        int inserted = processedEventRepository.insertIfNotExists(event.eventId(), eventType);
        if (inserted == 0) {
            log.info("Duplicate payment eventId={} ignored (already processed)", event.eventId());
            return;
        }

        // Downstream notification/analytics hook only — never debit or credit wallets here
        log.info("Processed payment eventId={} transactionReference={} amountPaise={}",
                event.eventId(), event.transactionReference(), event.amountPaise());
    }
}
