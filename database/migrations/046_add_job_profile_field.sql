-- Migration 046: Add job_profile field to candidates table
-- Stores the job profile that candidate is applying for (especially for general applications)

ALTER TABLE candidates ADD COLUMN IF NOT EXISTS job_profile VARCHAR(255);

-- Add index for filtering by job profile
CREATE INDEX IF NOT EXISTS idx_candidates_job_profile ON candidates(job_profile);

-- Add comment
COMMENT ON COLUMN candidates.job_profile IS 'Job profile/position the candidate is applying for';
