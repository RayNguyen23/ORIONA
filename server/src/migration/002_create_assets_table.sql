CREATE TABLE IF NOT EXISTS assets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    obj_url VARCHAR(255),                  -- Đường dẫn file 3D .obj
    total_value DECIMAL(18, 2) NOT NULL,   -- Tổng giá trị tài sản
    fragment_price DECIMAL(18, 8) NOT NULL, -- Giá mỗi mảnh hiện tại
    apy DECIMAL(5, 2) NOT NULL,            -- Lãi suất năm (ví dụ: 12.50%)
    status ENUM('LISTED', 'HIDDEN') DEFAULT 'LISTED',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;