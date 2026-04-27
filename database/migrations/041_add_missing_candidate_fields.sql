-- Migration 041: Add missing candidate fields for proper data storage
-- Fixes: Current CTC, Last CTC, Last Company not being saved

-- Add current_ctc column (stores current salary as decimal)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS current_ctc DECIMAL(10, 2);

-- Add last_ctc column (stores last salary for unemployed candidates)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS last_ctc DECIMAL(10, 2);

-- Add last_company column (stores previous company name)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS last_company VARCHAR(255);

-- Add currently_employed column (tracks employment status)
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS currently_employed BOOLEAN DEFAULT NULL;

-- Add indexes for filtering
CREATE INDEX IF NOT EXISTS idx_candidates_current_ctc ON candidates(current_ctc);
CREATE INDEX IF NOT EXISTS idx_candidates_currently_employed ON candidates(currently_employed);

-- Add comments
COMMENT ON COLUMN candidates.current_ctc IS 'Current CTC in lakhs (for employed candidates)';
COMMENT ON COLUMN candidates.last_ctc IS 'Last CTC in lakhs (for unemployed candidates)';
COMMENT ON COLUMN candidates.last_company IS 'Previous company name';
COMMENT ON COLUMN candidates.currently_employed IS 'Employment status: true=working, false=not working, null=unknown';
