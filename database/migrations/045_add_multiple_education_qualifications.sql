-- Migration: Convert education field to support multiple qualifications
-- This migration changes the education field from VARCHAR(255) to TEXT[] array

-- Step 1: Create a new column with array type
ALTER TABLE jobs_enhanced
  ADD COLUMN IF NOT EXISTS education_qualifications TEXT[];

-- Step 2: Migrate existing data from education to education_qualifications
UPDATE jobs_enhanced
SET education_qualifications = CASE 
  WHEN education IS NOT NULL AND education != '' THEN ARRAY[education]
  ELSE ARRAY[]::TEXT[]
END
WHERE education_qualifications IS NULL;

-- Step 3: Add comment for documentation
COMMENT ON COLUMN jobs_enhanced.education_qualifications IS 'Array of required education qualifications for the job (e.g. [''B.Tech'', ''MBA'', ''Any Graduate''])';

-- Step 4: Create index for better performance
CREATE INDEX IF NOT EXISTS idx_jobs_education_qualifications ON jobs_enhanced USING GIN(education_qualifications);
