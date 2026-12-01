-- Migration V24: Add operating hours and open/closed status to shop table
ALTER TABLE shop ADD COLUMN IF NOT EXISTS open_time VARCHAR(10) DEFAULT '09:00';
ALTER TABLE shop ADD COLUMN IF NOT EXISTS close_time VARCHAR(10) DEFAULT '21:00';
ALTER TABLE shop ADD COLUMN IF NOT EXISTS is_open BOOLEAN DEFAULT TRUE;
