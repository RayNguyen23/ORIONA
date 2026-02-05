-- Ensure portfolios has updated_at (fixes "Unknown column 'updated_at'" on BUY)
ALTER TABLE portfolios ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
