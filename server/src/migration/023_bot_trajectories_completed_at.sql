-- Add completed_at so we can show "Mission complete" when bot reaches target at target time
ALTER TABLE bot_trajectories ADD COLUMN completed_at TIMESTAMP NULL DEFAULT NULL AFTER is_active;
