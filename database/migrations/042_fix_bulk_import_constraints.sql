-- Migration 042: Fix bulk import constraints and add candidate_id column
-- Fixes: ON CONFLICT constraint errors during bulk import

-- Add candidate_id column if it doesn't exist
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS candidate_id VARCHAR(50) UNIQUE;

-- Ensure email has a unique constraint (it should from initial schema, but let's be safe)
-- First, check if constraint exists and remove duplicates if needed
DO $$
BEGIN
  -- Remove duplicate emails keeping the oldest record
  DELETE FROM candidates c1
  WHERE c1.id > (
    SELECT c2.id FROM candidates c2
    WHERE LOWER(c1.email) = LOWER(c2.email)
    ORDER BY c2.id ASC
    LIMIT 1
  );
  
  -- Add unique constraint on email if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'candidates' AND constraint_type = 'UNIQUE' AND constraint_name LIKE '%email%'
  ) THEN
    ALTER TABLE candidates ADD CONSTRAINT candidates_email_unique UNIQUE (email);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Constraint might already exist, continue
  NULL;
END $$;

-- Create index on candidate_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_candidates_candidate_id ON candidates(candidate_id);

-- Add comments
COMMENT ON COLUMN candidates.candidate_id IS 'Unique candidate identifier in format FLC-YY-JC-NNNN';
