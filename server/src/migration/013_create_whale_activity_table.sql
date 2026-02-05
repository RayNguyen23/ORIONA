CREATE TABLE IF NOT EXISTS whale_activity (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    asset_id INT NOT NULL,
    action ENUM('buy', 'sell') NOT NULL,
    fragments DECIMAL(18, 8) NOT NULL,
    total_value DECIMAL(18, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
    INDEX (user_id),
    INDEX (asset_id),
    INDEX (created_at),
    INDEX (total_value)
) ENGINE=InnoDB;
