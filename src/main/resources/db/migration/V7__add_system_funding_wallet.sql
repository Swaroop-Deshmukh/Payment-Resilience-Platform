-- Phase 9B: Dedicated system funding wallet for simulated demo top-ups

INSERT INTO users (full_name, email, status, password_hash, role)
VALUES ('System Funding Account', 'system-funding@paymentplatform.internal', 'SYSTEM', NULL, 'ADMIN')
ON CONFLICT (email) DO NOTHING;

INSERT INTO wallets (user_id, currency, balance_paise, version)
SELECT id, 'INR', 1000000000000, 0
FROM users
WHERE email = 'system-funding@paymentplatform.internal'
ON CONFLICT (user_id, currency) DO NOTHING;
