CREATE TABLE IF NOT EXISTS transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    asset_id INT NULL,                     -- NULL nếu là nạp/rút/reset
    type ENUM('BUY', 'SELL', 'DIVIDEND', 'DEPOSIT', 'RESET') NOT NULL,
    amount DECIMAL(18, 8) NOT NULL,        -- Số tiền giao dịch
    fee DECIMAL(18, 8) DEFAULT 0.00,       -- Phí sàn 2.5%
    status ENUM('PENDING', 'COMPLETED', 'FAILED') DEFAULT 'COMPLETED',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;