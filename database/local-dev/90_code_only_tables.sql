-- Local development only.
-- Tables the backend uses that no migration creates. Shapes are reconstructed
-- from the queries that read and write them.

CREATE TABLE IF NOT EXISTS account_users (
  id SERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (account_id, user_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  user_name VARCHAR(255),
  action_type VARCHAR(100),
  action_description TEXT,
  entity_type VARCHAR(100),
  entity_id INTEGER,
  ip_address VARCHAR(100),
  user_agent TEXT,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS audit_settings (
  id SERIAL PRIMARY KEY,
  retention_days INTEGER DEFAULT 90,
  auto_purge_enabled BOOLEAN DEFAULT false,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO audit_settings (retention_days, auto_purge_enabled)
SELECT 90, false WHERE NOT EXISTS (SELECT 1 FROM audit_settings);

CREATE TABLE IF NOT EXISTS user_invites (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  token VARCHAR(255) UNIQUE NOT NULL,
  role VARCHAR(50),
  invited_by INTEGER,
  expires_at TIMESTAMP NOT NULL,
  used BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS password_reset_codes (
  email VARCHAR(255) PRIMARY KEY,
  code VARCHAR(20) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS job_drafts (
  draft_id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE,
  job_title TEXT,
  job_domain TEXT,
  job_type TEXT,
  locations TEXT[],
  mode_of_job TEXT,
  min_experience NUMERIC,
  max_experience NUMERIC,
  skills TEXT[],
  min_salary NUMERIC,
  max_salary NUMERIC,
  show_salary_to_candidate BOOLEAN,
  job_description TEXT,
  selected_image TEXT,
  eligible_courses TEXT[],
  eligibility_criteria TEXT,
  selection_process TEXT,
  other_details TEXT,
  registration_schedule TEXT,
  registration_opening_date TIMESTAMP,
  registration_closing_date TIMESTAMP,
  about_organisation TEXT,
  website TEXT,
  industry TEXT,
  organisation_size TEXT,
  contact_person TEXT,
  job_close_days INTEGER,
  current_step INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_data (
  id SERIAL PRIMARY KEY,
  candidate_id VARCHAR(50) UNIQUE,
  job_id INTEGER,
  resume_score INTEGER,
  skills TEXT[],
  matched_skills TEXT[],
  missing_skills TEXT[],
  experience_years NUMERIC,
  education_level TEXT,
  extracted_text TEXT,
  analysis_summary TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS job_matches (
  id SERIAL PRIMARY KEY,
  candidate_id VARCHAR(50) NOT NULL,
  job_id INTEGER NOT NULL,
  match_score NUMERIC,
  matched_keywords TEXT[],
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (candidate_id, job_id)
);

CREATE TABLE IF NOT EXISTS contact_support (
  id SERIAL PRIMARY KEY,
  candidate_id VARCHAR(50),
  name VARCHAR(255),
  email VARCHAR(255),
  subject VARCHAR(500),
  message TEXT,
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  migration_name VARCHAR(255) UNIQUE NOT NULL,
  executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
