CREATE TABLE IF NOT EXISTS ghost_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type ENUM('positive', 'negative') NOT NULL,
    description TEXT,
    effect VARCHAR(255) NOT NULL,
    yield_modifier DECIMAL(5, 2) DEFAULT 0.00,
    trading_tax_modifier DECIMAL(5, 2) DEFAULT 0.00,
    duration_minutes INT NOT NULL,
    is_active BOOLEAN DEFAULT false,
    started_at TIMESTAMP NULL,
    ends_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (is_active),
    INDEX (ends_at)
) ENGINE=InnoDB;
