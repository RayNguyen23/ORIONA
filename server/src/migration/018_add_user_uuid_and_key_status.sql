-- Add uuid (for payment URL / security) and key_status (for "check key" = logged in on device)
ALTER TABLE users ADD COLUMN uuid CHAR(36) NULL UNIQUE;
ALTER TABLE users ADD COLUMN key_status TINYINT(1) NOT NULL DEFAULT 1;

-- Backfill uuid for existing users (MySQL UUID())
UPDATE users SET uuid = UUID() WHERE uuid IS NULL;

-- Make uuid NOT NULL after backfill
ALTER TABLE users MODIFY COLUMN uuid CHAR(36) NOT NULL;
