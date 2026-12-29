-- Phase 9: Add replay status and audit fields to consumer_dead_letters

ALTER TABLE consumer_dead_letters
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS replay_attempts INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS replayed_by VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS replayed_at TIMESTAMPTZ NULL;
