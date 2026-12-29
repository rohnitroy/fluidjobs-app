-- Lifting a restriction marks its approval record 'unrestricted', which the original check didn't allow
ALTER TABLE candidate_restriction_approvals DROP CONSTRAINT IF EXISTS candidate_restriction_approvals_status_check;
ALTER TABLE candidate_restriction_approvals ADD CONSTRAINT candidate_restriction_approvals_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'unrestricted'));
