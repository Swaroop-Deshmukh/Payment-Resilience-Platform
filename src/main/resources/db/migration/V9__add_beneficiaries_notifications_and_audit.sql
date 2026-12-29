-- Product Upgrade: Beneficiaries, Notifications, and Admin Audit Logs

CREATE TABLE IF NOT EXISTS beneficiaries (
    id                 BIGSERIAL PRIMARY KEY,
    user_id            BIGINT       NOT NULL REFERENCES users(id),
    target_wallet_id   BIGINT       NOT NULL REFERENCES wallets(id),
    nickname           VARCHAR(80)  NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_beneficiary_user_wallet UNIQUE (user_id, target_wallet_id)
);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_user_id ON beneficiaries(user_id);

CREATE TABLE IF NOT EXISTS notifications (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT       NOT NULL REFERENCES users(id),
    type         VARCHAR(40)  NOT NULL,
    title        VARCHAR(120) NOT NULL,
    message      VARCHAR(500) NOT NULL,
    is_read      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id               BIGSERIAL PRIMARY KEY,
    admin_email      VARCHAR(255) NOT NULL,
    action           VARCHAR(60)  NOT NULL,
    target_resource  VARCHAR(120) NOT NULL,
    result           VARCHAR(30)  NOT NULL,
    details          VARCHAR(500) NOT NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);
