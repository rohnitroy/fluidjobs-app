-- Migration: Add education qualification field to jobs_enhanced table
ALTER TABLE jobs_enhanced
  ADD COLUMN IF NOT EXISTS education VARCHAR(255);

COMMENT ON COLUMN jobs_enhanced.education IS 'Required education qualification for the job (e.g. B.Tech, MBA, Any Graduate)';
