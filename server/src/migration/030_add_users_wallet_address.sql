-- Link Ethereum wallet for on-chain fragment ownership (mint/burn)
ALTER TABLE users ADD COLUMN wallet_address VARCHAR(42) NULL;
-- Optional: unique so one wallet links to one account
-- ALTER TABLE users ADD UNIQUE INDEX idx_wallet_address (wallet_address);
