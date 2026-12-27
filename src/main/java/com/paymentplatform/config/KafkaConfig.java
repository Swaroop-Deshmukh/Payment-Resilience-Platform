package com.paymentplatform.config;

import com.paymentplatform.entity.ConsumerDeadLetter;
import com.paymentplatform.repository.ConsumerDeadLetterRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    private static final Logger log = LoggerFactory.getLogger(KafkaConfig.class);

    @Bean
    public CommonErrorHandler kafkaErrorHandler(ConsumerDeadLetterRepository deadLetterRepository) {
        return new DefaultErrorHandler((record, ex) -> {
            ConsumerDeadLetter dlq = new ConsumerDeadLetter();
            dlq.setTopic(record.topic());
            dlq.setPayload(record.value() != null ? record.value().toString() : "");
            String msg = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
            dlq.setErrorMessage(msg.length() > 500 ? msg.substring(0, 500) : msg);
            deadLetterRepository.save(dlq);
            log.error("Kafka consumer exhausted retries for topic={}, saved to consumer_dead_letters: {}",
                    record.topic(), msg);
        }, new FixedBackOff(200L, 2L));
    }
}
