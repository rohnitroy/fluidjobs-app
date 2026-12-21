-- Local development only.
-- Core tables that the numbered migrations assume already exist. The production
-- database was created before the migrations were written, so these were never
-- captured in a migration. Shapes are reconstructed from how the backend uses them.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255),
  google_id VARCHAR(255) UNIQUE,
  profile_picture TEXT,
  role VARCHAR(50) DEFAULT 'user',
  password_hash VARCHAR(255),
  phone VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Legacy table referenced by early migrations (later replaced by users with role SuperAdmin).
CREATE TABLE IF NOT EXISTS superadmins (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  name VARCHAR(255),
  password_hash VARCHAR(255),
  profile_picture TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts (
  account_id SERIAL PRIMARY KEY,
  account_name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'Active',
  locations TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS jobs_enhanced (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  company VARCHAR(255) NOT NULL,
  location VARCHAR(255),
  description TEXT,
  job_type VARCHAR(50),
  salary_range VARCHAR(100),
  experience_level VARCHAR(50),
  jd_pdf_url TEXT,
  job_domain VARCHAR(100),
  mode_of_job VARCHAR(50),
  min_experience INTEGER,
  max_experience INTEGER,
  skills TEXT[],
  min_salary DECIMAL(12,2),
  max_salary DECIMAL(12,2),
  show_salary_to_candidate BOOLEAN DEFAULT true,
  locations TEXT[],
  selected_image TEXT,
  jd_attachment_name TEXT,
  registration_opening_date TIMESTAMP,
  registration_closing_date TIMESTAMP,
  no_of_openings INTEGER DEFAULT 1,
  account_id INTEGER REFERENCES accounts(account_id),
  created_by_user_id INTEGER REFERENCES users(id),
  status VARCHAR(50) DEFAULT 'pending',
  approved_at TIMESTAMP,
  is_republish BOOLEAN DEFAULT false,
  posted_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Production candidates: numeric id plus the public candidate_id (e.g. FLC...) that every other table references.
CREATE TABLE IF NOT EXISTS candidates (
  id SERIAL PRIMARY KEY,
  candidate_id VARCHAR(50) UNIQUE,
  full_name VARCHAR(255),
  first_name VARCHAR(100),
  middle_name VARCHAR(100),
  last_name VARCHAR(100),
  name VARCHAR(255),
  email VARCHAR(255),
  phone_number VARCHAR(30),
  phone VARCHAR(50),
  password_hash VARCHAR(255),
  gender VARCHAR(50),
  marital_status VARCHAR(50),
  date_of_birth DATE,
  work_status VARCHAR(50),
  current_company VARCHAR(255),
  last_company VARCHAR(255),
  previous_company VARCHAR(255),
  notice_period VARCHAR(100),
  current_ctc NUMERIC,
  previous_ctc NUMERIC,
  last_ctc NUMERIC,
  expected_ctc NUMERIC,
  current_salary VARCHAR(100),
  expected_salary VARCHAR(100),
  experience INTEGER,
  experience_years NUMERIC(4,1),
  city VARCHAR(255),
  location VARCHAR(255),
  work_mode VARCHAR(50),
  mode_of_job VARCHAR(50),
  skills TEXT,
  college VARCHAR(255),
  course VARCHAR(255),
  primary_specialization VARCHAR(255),
  roll_no VARCHAR(100),
  blood_group VARCHAR(20),
  medical_history TEXT,
  disability VARCHAR(255),
  known_languages TEXT,
  dream_company VARCHAR(255),
  linkedin_url TEXT,
  resume_url TEXT,
  resume_link TEXT,
  resume_files JSONB DEFAULT '[]'::jsonb,
  profile_image_url TEXT,
  cover_image_url TEXT,
  job_profile VARCHAR(255),
  job_title VARCHAR(255),
  job_id INTEGER,
  currently_employed VARCHAR(10),
  joining_date VARCHAR(100),
  leaving_date VARCHAR(100),
  last_working_day VARCHAR(255),
  referred_by VARCHAR(255),
  source VARCHAR(100) DEFAULT 'Database',
  status VARCHAR(50) DEFAULT 'active',
  current_stage VARCHAR(100),
  current_stage_since TIMESTAMP,
  last_stage_change_at TIMESTAMP,
  last_stage_change_by VARCHAR(255),
  ip_address VARCHAR(45),
  ip_location VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Migration 016 renames columns on this table, so it must exist first.
CREATE TABLE IF NOT EXISTS candidate_unrestrictions (
  id SERIAL PRIMARY KEY,
  candidate_id VARCHAR(255) NOT NULL,
  user_id INTEGER,
  reason TEXT,
  unrestricted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
