-- Migration: Add team_assignments JSONB column to jobs_enhanced
-- Stores { userId: string[] } map of user → responsibilities (stage slugs)

ALTER TABLE jobs_enhanced
  ADD COLUMN IF NOT EXISTS team_assignments JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN jobs_enhanced.team_assignments IS 'Map of userId -> array of responsibility slugs (e.g. cv_shortlist_reviewer, l1_technical_interviewer)';
