package com.paymentplatform.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.paymentplatform.dto.PaymentCompletedEvent;
import com.paymentplatform.entity.ConsumerDeadLetter;
import com.paymentplatform.repository.ConsumerDeadLetterRepository;
import com.paymentplatform.repository.ProcessedEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class PaymentEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(PaymentEventConsumer.class);

    private final ObjectMapper objectMapper;
    private final ProcessedEventRepository processedEventRepository;
    private final ConsumerDeadLetterRepository consumerDeadLetterRepository;
    private final String topic;

    public PaymentEventConsumer(
            ObjectMapper objectMapper,
            ProcessedEventRepository processedEventRepository,
            ConsumerDeadLetterRepository consumerDeadLetterRepository,
            @Value("${app.kafka.topic.payment-events:payment-events}") String topic) {
        this.objectMapper = objectMapper;
        this.processedEventRepository = processedEventRepository;
        this.consumerDeadLetterRepository = consumerDeadLetterRepository;
        this.topic = topic;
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
            recordDeadLetter(null, payload, "Malformed JSON payload: " + ex.getMessage());
            return;
        }

        if (event.eventId() == null || event.eventId().isBlank() || event.transactionReference() == null) {
            recordDeadLetter(event.eventId(), payload, "Missing required eventId or transactionReference");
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

    private void recordDeadLetter(String eventId, String payload, String errorMessage) {
        ConsumerDeadLetter dlq = new ConsumerDeadLetter();
        dlq.setEventId(eventId);
        dlq.setTopic(topic);
        dlq.setPayload(payload != null ? payload : "");
        dlq.setErrorMessage(errorMessage.length() > 500 ? errorMessage.substring(0, 500) : errorMessage);
        consumerDeadLetterRepository.save(dlq);
        log.warn("Moved invalid payment event to consumer_dead_letters: {}", dlq.getErrorMessage());
    }
}
