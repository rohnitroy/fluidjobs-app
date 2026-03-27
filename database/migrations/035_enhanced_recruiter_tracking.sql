-- Migration: Enhanced Recruiter and Stage Assignment Tracking
-- Description: Add fields to track recruiter changes and stage user assignments
-- Date: 2026-03-27

-- =====================================================
-- ENHANCE STAGE HISTORY TABLE
-- =====================================================

-- Add recruiter tracking fields to candidate_stage_history
ALTER TABLE candidate_stage_history 
ADD COLUMN IF NOT EXISTS assigned_recruiter_id INTEGER,
ADD COLUMN IF NOT EXISTS assigned_recruiter_name VARCHAR(255),
ADD COLUMN IF NOT EXISTS recruiter_assignment_method VARCHAR(20) CHECK (recruiter_assignment_method IN ('self', 'admin', 'system')),
ADD COLUMN IF NOT EXISTS stage_assigned_users JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS previous_recruiter_id INTEGER,
ADD COLUMN IF NOT EXISTS previous_recruiter_name VARCHAR(255),
ADD COLUMN IF NOT EXISTS is_recruiter_change BOOLEAN DEFAULT FALSE;

-- Add indexes for new fields
CREATE INDEX IF NOT EXISTS idx_stage_history_recruiter ON candidate_stage_history(assigned_recruiter_id);
CREATE INDEX IF NOT EXISTS idx_stage_history_recruiter_change ON candidate_stage_history(is_recruiter_change) WHERE is_recruiter_change = TRUE;

-- =====================================================
-- CREATE RECRUITER ASSIGNMENT HISTORY TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS candidate_recruiter_history (
    id SERIAL PRIMARY KEY,
    candidate_id VARCHAR(255) NOT NULL REFERENCES candidates(candidate_id) ON DELETE CASCADE,
    job_id INTEGER NOT NULL,
    
    -- Recruiter Information
    recruiter_id INTEGER NOT NULL,
    recruiter_name VARCHAR(255) NOT NULL,
    recruiter_role VARCHAR(50),
    
    -- Assignment Details
    assignment_method VARCHAR(20) NOT NULL CHECK (assignment_method IN ('self', 'admin', 'system')),
    assigned_by_user_id INTEGER,
    assigned_by_name VARCHAR(255),
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Previous Recruiter (for changes)
    previous_recruiter_id INTEGER,
    previous_recruiter_name VARCHAR(255),
    is_change BOOLEAN DEFAULT FALSE,
    
    -- Stage Context
    stage_at_assignment VARCHAR(100),
    
    -- Metadata
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for recruiter history
CREATE INDEX idx_recruiter_history_candidate ON candidate_recruiter_history(candidate_id);
CREATE INDEX idx_recruiter_history_job ON candidate_recruiter_history(job_id);
CREATE INDEX idx_recruiter_history_recruiter ON candidate_recruiter_history(recruiter_id);
CREATE INDEX idx_recruiter_history_assigned_at ON candidate_recruiter_history(assigned_at DESC);

-- =====================================================
-- CREATE STAGE USER ASSIGNMENT HISTORY TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS candidate_stage_user_assignments (
    id SERIAL PRIMARY KEY,
    candidate_id VARCHAR(255) NOT NULL REFERENCES candidates(candidate_id) ON DELETE CASCADE,
    job_id INTEGER NOT NULL,
    
    -- Stage Information
    stage_name VARCHAR(100) NOT NULL,
    
    -- Assigned Users (can be multiple)
    assigned_user_ids INTEGER[] NOT NULL,
    assigned_user_names TEXT[] NOT NULL,
    
    -- Assignment Details
    assigned_by_user_id INTEGER,
    assigned_by_name VARCHAR(255),
    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Stage Entry/Exit
    stage_entered_at TIMESTAMP,
    stage_exited_at TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    
    -- Metadata
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for stage user assignments
CREATE INDEX idx_stage_user_assignments_candidate ON candidate_stage_user_assignments(candidate_id);
CREATE INDEX idx_stage_user_assignments_job ON candidate_stage_user_assignments(job_id);
CREATE INDEX idx_stage_user_assignments_stage ON candidate_stage_user_assignments(stage_name);
CREATE INDEX idx_stage_user_assignments_active ON candidate_stage_user_assignments(is_active) WHERE is_active = TRUE;

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE candidate_recruiter_history IS 'Tracks all recruiter assignments and changes for candidates';
COMMENT ON TABLE candidate_stage_user_assignments IS 'Tracks which users are assigned to handle candidates at specific stages';
COMMENT ON COLUMN candidate_stage_history.assigned_recruiter_id IS 'ID of the recruiter assigned to this candidate at the time of this stage movement';
COMMENT ON COLUMN candidate_stage_history.recruiter_assignment_method IS 'How the recruiter was assigned: self (self-assigned), admin (assigned by admin/superadmin), system (auto-assigned)';
COMMENT ON COLUMN candidate_stage_history.stage_assigned_users IS 'JSONB array of users assigned to handle this candidate at this stage';
