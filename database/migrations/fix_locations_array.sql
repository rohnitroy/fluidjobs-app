-- Migration: Fix locations array for existing jobs
-- This migration converts location strings to proper TEXT[] arrays for all existing jobs

-- Step 1: For jobs where locations is NULL or empty, populate from location column
UPDATE jobs_enhanced 
SET locations = string_to_array(
  TRIM(
    REGEXP_REPLACE(location, '\s+', ' ', 'g'),
    ' '
  ),
  ','
)
WHERE (locations IS NULL OR locations = '{}' OR array_length(locations, 1) IS NULL)
AND location IS NOT NULL
AND location != '';

-- Step 2: For jobs with empty location, set locations to empty array
UPDATE jobs_enhanced 
SET locations = '{}'::text[]
WHERE (locations IS NULL OR locations = '{}' OR array_length(locations, 1) IS NULL)
AND (location IS NULL OR location = '');

-- Step 3: Trim whitespace from each location element
UPDATE jobs_enhanced
SET locations = array_agg(TRIM(elem))
FROM (
  SELECT id, UNNEST(locations) as elem
  FROM jobs_enhanced
  WHERE locations IS NOT NULL AND array_length(locations, 1) > 0
) t
WHERE jobs_enhanced.id = t.id
GROUP BY jobs_enhanced.id;

-- Verify the fix
SELECT COUNT(*) as total_jobs, 
       COUNT(CASE WHEN locations IS NOT NULL AND array_length(locations, 1) > 0 THEN 1 END) as jobs_with_locations,
       COUNT(CASE WHEN locations IS NULL OR locations = '{}' THEN 1 END) as jobs_without_locations
FROM jobs_enhanced;
