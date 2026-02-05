CREATE TABLE IF NOT EXISTS price_alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    asset_id INT NOT NULL,
    target_price DECIMAL(18, 8) NOT NULL,
    direction ENUM('above', 'below') NOT NULL DEFAULT 'above',
    is_triggered TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    triggered_at TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
    INDEX (user_id),
    INDEX (asset_id),
    INDEX (asset_id, is_triggered)
) ENGINE=InnoDB;
