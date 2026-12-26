-- Phase 5 Reliability: Add PROCESSING status, locked_at lease, and claim_token

ALTER TABLE outbox_events
    DROP CONSTRAINT IF EXISTS outbox_events_status_check;

ALTER TABLE outbox_events
    ADD CONSTRAINT outbox_events_status_check CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED'));

ALTER TABLE outbox_events
    ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS claim_token VARCHAR(64) NULL;

CREATE INDEX IF NOT EXISTS idx_outbox_processing_locked_at ON outbox_events(status, locked_at);
