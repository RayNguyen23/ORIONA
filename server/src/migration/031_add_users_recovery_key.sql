-- Recovery key for login (one-time shown at signup; user saves it)
ALTER TABLE users ADD COLUMN recovery_key_lookup VARCHAR(20) NULL;
ALTER TABLE users ADD COLUMN recovery_key_hash VARCHAR(255) NULL;
CREATE INDEX idx_recovery_key_lookup ON users (recovery_key_lookup);
