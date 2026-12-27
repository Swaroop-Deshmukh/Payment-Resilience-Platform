-- Phase 8: Outbox retry/dead-letter, consumer dead-letters, and reconciliation history

ALTER TABLE outbox_events
    DROP CONSTRAINT IF EXISTS outbox_events_status_check;

ALTER TABLE outbox_events
    ADD CONSTRAINT outbox_events_status_check CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD_LETTER'));

ALTER TABLE outbox_events
    ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_error VARCHAR(500) NULL;

CREATE INDEX IF NOT EXISTS idx_outbox_retry_schedule
    ON outbox_events(status, next_retry_at, created_at);

CREATE TABLE IF NOT EXISTS consumer_dead_letters (
    id             BIGSERIAL PRIMARY KEY,
    event_id       VARCHAR(64)  NULL,
    topic          VARCHAR(120) NOT NULL,
    payload        TEXT         NOT NULL,
    error_message  VARCHAR(500) NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consumer_dlq_created_at ON consumer_dead_letters(created_at DESC);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
    id                                    BIGSERIAL PRIMARY KEY,
    status                                VARCHAR(20) NOT NULL,
    total_debits_paise                    BIGINT      NOT NULL,
    total_credits_paise                   BIGINT      NOT NULL,
    ledger_balanced                       BOOLEAN     NOT NULL,
    mismatched_wallets_count              BIGINT      NOT NULL,
    invalid_completed_transactions_count  BIGINT      NOT NULL,
    total_wallets_checked                 BIGINT      NOT NULL,
    total_completed_transactions_checked  BIGINT      NOT NULL,
    started_at                            TIMESTAMPTZ NOT NULL,
    completed_at                          TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS reconciliation_mismatches (
    id              BIGSERIAL PRIMARY KEY,
    run_id          BIGINT       NOT NULL REFERENCES reconciliation_runs(id),
    mismatch_type   VARCHAR(40)  NOT NULL,
    entity_type     VARCHAR(30)  NOT NULL,
    entity_id       VARCHAR(64)  NOT NULL,
    expected_value  VARCHAR(120) NOT NULL,
    actual_value    VARCHAR(120) NOT NULL,
    details         VARCHAR(500) NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_mismatches_run_id ON reconciliation_mismatches(run_id);
