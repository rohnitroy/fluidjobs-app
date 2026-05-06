-- Migration 043: Create candidate_pipeline_stages table for tracking candidate progress
-- Used by bulk import to track candidates added to jobs

CREATE TABLE IF NOT EXISTS candidate_pipeline_stages (
  id SERIAL PRIMARY KEY,
  job_id INTEGER NOT NULL REFERENCES jobs_enhanced(id) ON DELETE CASCADE,
  candidate_id VARCHAR(50) NOT NULL REFERENCES candidates(candidate_id) ON DELETE CASCADE,
  current_stage VARCHAR(100) DEFAULT 'Applied',
  stage_history JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(job_id, candidate_id)
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_candidate_pipeline_stages_job ON candidate_pipeline_stages(job_id);
CREATE INDEX IF NOT EXISTS idx_candidate_pipeline_stages_candidate ON candidate_pipeline_stages(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_pipeline_stages_stage ON candidate_pipeline_stages(current_stage);

-- Add comments
COMMENT ON TABLE candidate_pipeline_stages IS 'Tracks candidate progress through job pipeline stages';
COMMENT ON COLUMN candidate_pipeline_stages.stage_history IS 'JSON array of stage transitions with timestamps';
