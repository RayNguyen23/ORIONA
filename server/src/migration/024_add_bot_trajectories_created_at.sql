-- Ensure bot_trajectories has created_at (fixes "Unknown column 'bt.created_at'" in getBotsStatus)
ALTER TABLE bot_trajectories ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER is_active;
