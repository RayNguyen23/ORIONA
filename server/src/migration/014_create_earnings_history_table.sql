CREATE TABLE IF NOT EXISTS earnings_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    amount DECIMAL(18, 8) NOT NULL,
    source VARCHAR(255) NOT NULL,
    asset_id INT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE SET NULL,
    INDEX (user_id),
    INDEX (timestamp),
    INDEX (asset_id)
) ENGINE=InnoDB;
