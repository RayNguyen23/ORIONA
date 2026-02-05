CREATE TABLE IF NOT EXISTS bot_trajectories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    asset_id INT NOT NULL,
    target_price DECIMAL(18, 8) NOT NULL,
    duration_minutes INT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
    INDEX (asset_id),
    INDEX (is_active)
) ENGINE=InnoDB;
