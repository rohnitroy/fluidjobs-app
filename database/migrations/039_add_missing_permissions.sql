-- Migration 039: Add missing permissions and update role defaults
-- Adds permissions referenced in PermissionsContext but missing from DB

BEGIN;

-- Insert missing permissions (ON CONFLICT DO NOTHING is safe to re-run)
INSERT INTO permissions (name, description, category) VALUES
  ('create_candidates',       'Create candidate profiles',              'candidate_management'),
  ('edit_candidates',         'Edit candidate profiles',                'candidate_management'),
  ('export_candidates',       'Export candidate data',                  'candidate_management'),
  ('view_pipeline',           'View recruitment pipeline',              'pipeline'),
  ('edit_pipeline',           'Edit pipeline stages',                   'pipeline'),
  ('manage_interviews',       'Schedule and manage interviews',         'interviews'),
  ('add_interview_feedback',  'Add feedback to interviews',             'interviews'),
  ('send_invites',            'Send candidate invitations',             'invitations'),
  ('bulk_import',             'Bulk import candidates',                 'invitations'),
  ('view_reports',            'View reports',                           'reports'),
  ('export_reports',          'Export reports',                         'reports'),
  ('view_job_analytics',      'View job analytics',                     'reports'),
  ('edit_job_settings',       'Edit job settings',                      'job_management'),
  ('track_own_approvals',     'Track own approval requests',            'approval_management')
ON CONFLICT (name) DO NOTHING;

-- SuperAdmin gets all permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'SuperAdmin', id, true FROM permissions
ON CONFLICT (role, permission_id) DO NOTHING;

-- Admin gets most permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'Admin', id, true FROM permissions
WHERE name IN (
  'create_candidates', 'edit_candidates', 'export_candidates',
  'view_pipeline', 'edit_pipeline',
  'manage_interviews', 'add_interview_feedback',
  'send_invites', 'bulk_import',
  'view_reports', 'export_reports', 'view_job_analytics',
  'edit_job_settings', 'track_own_approvals'
)
ON CONFLICT (role, permission_id) DO NOTHING;

-- Recruiter permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'Recruiter', id, true FROM permissions
WHERE name IN (
  'create_candidates', 'edit_candidates',
  'view_pipeline', 'edit_pipeline',
  'manage_interviews', 'add_interview_feedback',
  'send_invites', 'bulk_import',
  'view_job_analytics', 'edit_job_settings',
  'track_own_approvals'
)
ON CONFLICT (role, permission_id) DO NOTHING;

-- HR permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'HR', id, true FROM permissions
WHERE name IN (
  'create_candidates', 'edit_candidates',
  'view_pipeline',
  'manage_interviews', 'add_interview_feedback',
  'view_reports', 'view_job_analytics'
)
ON CONFLICT (role, permission_id) DO NOTHING;

-- Sales permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'Sales', id, true FROM permissions
WHERE name IN (
  'view_pipeline', 'track_own_approvals', 'edit_job_settings'
)
ON CONFLICT (role, permission_id) DO NOTHING;

-- Interviewer permissions
INSERT INTO role_permissions (role, permission_id, is_default)
SELECT 'Interviewer', id, true FROM permissions
WHERE name IN (
  'view_pipeline', 'add_interview_feedback'
)
ON CONFLICT (role, permission_id) DO NOTHING;

COMMIT;
