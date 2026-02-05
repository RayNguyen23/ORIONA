CREATE TABLE IF NOT EXISTS market_stats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total_tvl DECIMAL(18, 2) DEFAULT 0,
    volume_24h DECIMAL(18, 2) DEFAULT 0,
    fees_24h DECIMAL(18, 2) DEFAULT 0,
    trades_last_hour INT DEFAULT 0,
    active_users INT DEFAULT 0,
    INDEX (timestamp)
) ENGINE=InnoDB;
