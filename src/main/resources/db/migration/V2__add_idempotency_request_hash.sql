-- Phase 4: Add request_hash to idempotency_records (nullable for existing records)
ALTER TABLE idempotency_records
    ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64) NULL;
