-- Add WITHDRAW to transactions type enum
ALTER TABLE transactions MODIFY COLUMN type ENUM('BUY', 'SELL', 'DIVIDEND', 'DEPOSIT', 'RESET', 'WITHDRAW') NOT NULL;
