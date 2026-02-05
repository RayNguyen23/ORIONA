-- Ensure price_history has created_at (fixes "Unknown column 'created_at'" if table was created without it)
ALTER TABLE price_history ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER price;
