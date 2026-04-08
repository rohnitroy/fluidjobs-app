-- Migration 038: Add AI insights columns to job_applications
-- Non-breaking: all columns are nullable, no existing columns modified

ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS matched_skills JSONB,
  ADD COLUMN IF NOT EXISTS missing_skills JSONB,
  ADD COLUMN IF NOT EXISTS ai_summary TEXT;

-- Index for fast Top Matches queries (score DESC)
CREATE INDEX IF NOT EXISTS idx_job_applications_resume_score
  ON job_applications (job_id, resume_score DESC NULLS LAST);
