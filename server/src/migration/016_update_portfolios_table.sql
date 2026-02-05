-- Add purchase_price_avg column to portfolios table
-- Note: MySQL doesn't support IF NOT EXISTS in ALTER TABLE
-- The migration service will handle errors if column already exists

ALTER TABLE portfolios ADD COLUMN purchase_price_avg DECIMAL(18, 8) DEFAULT 0.00;

-- Update existing rows to use current asset price as average
UPDATE portfolios p
JOIN assets a ON p.asset_id = a.id
SET p.purchase_price_avg = a.fragment_price
WHERE p.purchase_price_avg = 0.00 OR p.purchase_price_avg IS NULL;
