-- Clear all applications and candidates for testing
-- Run this on production database:
-- psql -h 72.60.103.151 -U fluidadmin -d fluiddb -f clear-applications.sql

BEGIN;

-- Delete candidate pipeline stages
DELETE FROM candidate_pipeline_stages;

-- Delete job applications
DELETE FROM job_applications;

-- Delete all candidates
DELETE FROM candidates;

-- Delete candidate comments
DELETE FROM candidate_comments;

-- Delete candidate edit history
DELETE FROM candidate_edit_history;

-- Delete job candidate assignments
DELETE FROM job_candidate_assignments;

-- Delete resume analysis logs
DELETE FROM resume_analysis_logs;

COMMIT;

-- Show summary
SELECT 
  'Pipeline stages deleted' as action,
  (SELECT COUNT(*) FROM candidate_pipeline_stages) as remaining_count
UNION ALL
SELECT 
  'Job applications deleted',
  (SELECT COUNT(*) FROM job_applications)
UNION ALL
SELECT 
  'Candidates deleted',
  (SELECT COUNT(*) FROM candidates)
UNION ALL
SELECT 
  'Comments deleted',
  (SELECT COUNT(*) FROM candidate_comments)
UNION ALL
SELECT 
  'Edit history deleted',
  (SELECT COUNT(*) FROM candidate_edit_history)
UNION ALL
SELECT 
  'Assignments deleted',
  (SELECT COUNT(*) FROM job_candidate_assignments)
UNION ALL
SELECT 
  'Analysis logs deleted',
  (SELECT COUNT(*) FROM resume_analysis_logs);
