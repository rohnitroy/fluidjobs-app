-- Local development only.
-- Columns the backend reads or writes that the migrations never add.
-- Production evidently has these; without them the matching screens fail locally.

ALTER TABLE candidates ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'Candidate';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP;

ALTER TABLE jobs_enhanced
  ADD COLUMN IF NOT EXISTS hiring_process JSONB,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS unpublish_reason TEXT,
  ADD COLUMN IF NOT EXISTS primary_recruiter_id INTEGER;

-- The code records who restricted a candidate in user_id, not admin_id.
ALTER TABLE candidate_restrictions ADD COLUMN IF NOT EXISTS user_id INTEGER;
ALTER TABLE candidate_restrictions ALTER COLUMN admin_id DROP NOT NULL;

ALTER TABLE candidate_restriction_approvals
  ADD COLUMN IF NOT EXISTS unrestricted_by_user_id INTEGER,
  ADD COLUMN IF NOT EXISTS unrestricted_by_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS unrestricted_by_role VARCHAR(50),
  ADD COLUMN IF NOT EXISTS unrestricted_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS unrestriction_reason TEXT;
-- "My approvals" reads requested_by; requests are stored in requested_by_user_id.
ALTER TABLE candidate_restriction_approvals
  ADD COLUMN IF NOT EXISTS requested_by INTEGER GENERATED ALWAYS AS (requested_by_user_id) STORED;

ALTER TABLE candidate_pipeline_stages ADD COLUMN IF NOT EXISTS updated_by VARCHAR(255);

-- Saved jobs are keyed by candidate; migration 011 had switched them to user_id.
ALTER TABLE saved_jobs ADD COLUMN IF NOT EXISTS candidate_id VARCHAR(50);
ALTER TABLE saved_jobs ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE job_attachments
  ADD COLUMN IF NOT EXISTS attachment_id SERIAL,
  ADD COLUMN IF NOT EXISTS original_name TEXT,
  ADD COLUMN IF NOT EXISTS file_path TEXT,
  ADD COLUMN IF NOT EXISTS file_size INTEGER,
  ADD COLUMN IF NOT EXISTS attachment_type VARCHAR(50);

-- Resume form contact sub-tables (candidate side).
CREATE TABLE IF NOT EXISTS phone_numbers (
  id SERIAL PRIMARY KEY, contact_detail_id INTEGER, phone_code VARCHAR(10), phone_number VARCHAR(30),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS emails (
  id SERIAL PRIMARY KEY, contact_detail_id INTEGER, email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS web_links (
  id SERIAL PRIMARY KEY, contact_detail_id INTEGER, link_type VARCHAR(50), url TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);

-- Interviews v2 stores the stage in interview_stage and the interviewer by email,
-- so the older required columns are left empty.
ALTER TABLE interviews ALTER COLUMN interviewer_user_id DROP NOT NULL;
ALTER TABLE interviews ALTER COLUMN interview_round DROP NOT NULL;
