-- Dividend Reinvestment (DRIP): per-asset toggle to auto-reinvest streaming dividends into the same asset
ALTER TABLE portfolios ADD COLUMN drip_enabled TINYINT(1) NOT NULL DEFAULT 0;
