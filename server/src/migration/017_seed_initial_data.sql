-- Seed initial market stats (if table is empty)
INSERT INTO market_stats (total_tvl, volume_24h, fees_24h, trades_last_hour, active_users) SELECT 0, 0, 0, 0, 0 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM market_stats LIMIT 1);
