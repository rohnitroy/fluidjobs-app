-- Create table to track resume analysis attempts
CREATE TABLE IF NOT EXISTS resume_analysis_logs (
    id SERIAL PRIMARY KEY,
    application_id INTEGER REFERENCES job_applications(application_id) ON DELETE CASCADE,
    candidate_id VARCHAR(50),
    job_id INTEGER,
    
    -- Status tracking
    status VARCHAR(50) NOT NULL, -- 'started', 'pdf_extracted', 'vision_success', 'vision_failed', 'llm_success', 'llm_failed', 'completed', 'error'
    step VARCHAR(100), -- Current step being executed
    
    -- Details
    pdf_size INTEGER, -- Size of PDF in bytes
    text_extracted_length INTEGER, -- Length of extracted text
    extraction_method VARCHAR(50), -- 'vision_api', 'pdf_parse', 'none'
    
    -- Results
    resume_score INTEGER,
    skills_count INTEGER,
    matched_skills_count INTEGER,
    missing_skills_count INTEGER,
    
    -- Error tracking
    error_message TEXT,
    error_stack TEXT,
    
    -- Timing
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    duration_ms INTEGER,
    
    -- Environment info
    sarvam_enabled BOOLEAN,
    has_api_key BOOLEAN,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for quick lookups
CREATE INDEX IF NOT EXISTS idx_resume_analysis_logs_application ON resume_analysis_logs(application_id);
CREATE INDEX IF NOT EXISTS idx_resume_analysis_logs_status ON resume_analysis_logs(status);
CREATE INDEX IF NOT EXISTS idx_resume_analysis_logs_created ON resume_analysis_logs(created_at DESC);

-- Add comment
COMMENT ON TABLE resume_analysis_logs IS 'Tracks resume analysis attempts for debugging without server logs';
