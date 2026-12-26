-- Phase 2: Initial payment platform schema

CREATE TABLE IF NOT EXISTS users (
    id          BIGSERIAL PRIMARY KEY,
    full_name   VARCHAR(120) NOT NULL,
    email       VARCHAR(255) NOT NULL UNIQUE,
    status      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallets (
    id             BIGSERIAL PRIMARY KEY,
    user_id        BIGINT      NOT NULL REFERENCES users(id),
    currency       VARCHAR(3)  NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    balance_paise  BIGINT      NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
    version        BIGINT      NOT NULL DEFAULT 0,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_wallets_user_currency UNIQUE (user_id, currency)
);

CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);

CREATE TABLE IF NOT EXISTS transactions (
    id                     BIGSERIAL PRIMARY KEY,
    transaction_reference  VARCHAR(64) NOT NULL UNIQUE,
    source_wallet_id       BIGINT      NOT NULL REFERENCES wallets(id),
    destination_wallet_id  BIGINT      NOT NULL REFERENCES wallets(id),
    amount_paise           BIGINT      NOT NULL CHECK (amount_paise > 0),
    currency               VARCHAR(3)  NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    status                 VARCHAR(20) NOT NULL,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at           TIMESTAMPTZ NULL,
    CONSTRAINT chk_transactions_distinct_wallets CHECK (source_wallet_id <> destination_wallet_id)
);

CREATE INDEX IF NOT EXISTS idx_transactions_source_wallet ON transactions(source_wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_dest_wallet   ON transactions(destination_wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status        ON transactions(status);

CREATE TABLE IF NOT EXISTS idempotency_records (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT       NOT NULL REFERENCES users(id),
    idempotency_key  VARCHAR(100) NOT NULL,
    transaction_id   BIGINT       NULL REFERENCES transactions(id),
    status           VARCHAR(20)  NOT NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_idempotency_user_key UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_transaction_id ON idempotency_records(transaction_id);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id              BIGSERIAL PRIMARY KEY,
    transaction_id  BIGINT      NOT NULL REFERENCES transactions(id),
    wallet_id       BIGINT      NOT NULL REFERENCES wallets(id),
    entry_type      VARCHAR(10) NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
    amount_paise    BIGINT      NOT NULL CHECK (amount_paise > 0),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_transaction_id ON ledger_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_ledger_wallet_id      ON ledger_entries(wallet_id);
