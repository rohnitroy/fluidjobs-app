-- Test script for migration 035_enhanced_recruiter_tracking.sql
-- Run: psql -d fluidjobs -f backend/test-migration.sql

\echo '=== Testing Enhanced Recruiter Tracking Tables ==='

-- Check if tables exist
\echo '\n1. Checking if tables exist...'
SELECT 
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'candidate_recruiter_history')
        THEN '✓ candidate_recruiter_history exists'
        ELSE '✗ candidate_recruiter_history missing'
    END as table_check
UNION ALL
SELECT 
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'candidate_stage_user_assignments')
        THEN '✓ candidate_stage_user_assignments exists'
        ELSE '✗ candidate_stage_user_assignments missing'
    END;

-- Check indexes
\echo '\n2. Checking indexes...'
SELECT indexname, tablename 
FROM pg_indexes 
WHERE tablename IN ('candidate_recruiter_history', 'candidate_stage_user_assignments')
ORDER BY tablename, indexname;

-- Check columns in candidate_stage_history
\echo '\n3. Checking new columns in candidate_stage_history...'
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'candidate_stage_history' 
  AND column_name IN (
    'assigned_recruiter_id', 'assigned_recruiter_name', 
    'recruiter_assignment_method', 'stage_assigned_users'
  );

\echo '\n=== Migration Test Complete ==='
