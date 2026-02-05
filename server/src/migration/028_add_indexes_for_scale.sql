-- Scaling: indexes for high load (1M users)
-- transactions: market stats by time + user transaction lists
ALTER TABLE transactions ADD INDEX idx_created_at_status (created_at, status);
ALTER TABLE transactions ADD INDEX idx_user_created (user_id, created_at);
