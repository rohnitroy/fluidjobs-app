-- Fix job_applications to allow public applications (no user_id)
-- Public applicants don't have a user account, so user_id must be nullable

ALTER TABLE job_applications ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE job_applications ALTER COLUMN user_id TYPE VARCHAR(50) USING user_id::VARCHAR;
ALTER TABLE job_applications ALTER COLUMN candidate_id TYPE VARCHAR(50) USING candidate_id::VARCHAR;

-- Drop FK on user_id if it still exists (public applicants have no users record)
ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_user_id_fkey;

-- Ensure resume_path column exists
ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS resume_path VARCHAR(500);
