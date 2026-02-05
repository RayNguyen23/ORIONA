-- Add missing columns to assets table
-- Note: MySQL doesn't support IF NOT EXISTS in ALTER TABLE
-- The migration service will handle errors if columns already exist

-- Add total_fragments
ALTER TABLE assets ADD COLUMN total_fragments INT DEFAULT 1000;

-- Add available_fragments  
ALTER TABLE assets ADD COLUMN available_fragments INT DEFAULT 1000;

-- Add category
ALTER TABLE assets ADD COLUMN category VARCHAR(100) DEFAULT 'digital';

-- Add base_yield_percent
ALTER TABLE assets ADD COLUMN base_yield_percent DECIMAL(5, 2) DEFAULT 0.00;

-- Add current_yield_percent
ALTER TABLE assets ADD COLUMN current_yield_percent DECIMAL(5, 2) DEFAULT 0.00;

-- Add obj_url if it doesn't exist (original table definition has it)
ALTER TABLE assets ADD COLUMN obj_url VARCHAR(255) NULL;

-- Add obj_path (for compatibility with adminController)
ALTER TABLE assets ADD COLUMN obj_path VARCHAR(255) NULL;

-- Sync obj_path with obj_url for existing rows (only if obj_url column exists)
-- Note: This UPDATE may fail if obj_url doesn't exist, which is handled by the migration service
UPDATE assets 
SET obj_path = COALESCE(obj_path, obj_url)
WHERE obj_path IS NULL AND obj_url IS NOT NULL;

-- Update existing rows to set defaults for new columns
UPDATE assets 
SET 
    total_fragments = COALESCE(total_fragments, FLOOR(total_value / fragment_price)),
    available_fragments = COALESCE(available_fragments, FLOOR(total_value / fragment_price)),
    base_yield_percent = COALESCE(base_yield_percent, apy),
    current_yield_percent = COALESCE(current_yield_percent, apy)
WHERE total_fragments IS NULL OR available_fragments IS NULL OR base_yield_percent IS NULL OR current_yield_percent IS NULL;
