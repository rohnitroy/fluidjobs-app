import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

// All permission names used in the app
export type Permission =
  | 'view_dashboard' | 'view_analytics'
  | 'view_jobs' | 'create_jobs' | 'edit_jobs' | 'delete_jobs' | 'publish_jobs' | 'approve_jobs'
  | 'view_job_analytics' | 'edit_job_settings'
  | 'view_candidates' | 'create_candidates' | 'edit_candidates' | 'delete_candidates'
  | 'export_candidates' | 'manage_candidates' | 'restrict_candidates'
  | 'manage_candidate_stages' | 'restrict_candidate' | 'unrestrict_candidate'
  | 'view_pipeline' | 'edit_pipeline'
  | 'manage_interviews' | 'add_interview_feedback'
  | 'send_invites' | 'bulk_import'
  | 'view_accounts' | 'create_accounts' | 'edit_accounts' | 'delete_accounts'
  | 'manage_account_users' | 'assign_accounts'
  | 'view_users' | 'create_users' | 'edit_users' | 'delete_users' | 'manage_permissions'
  | 'view_reports' | 'export_reports'
  | 'view_approvals' | 'approve_requests' | 'track_own_approvals'
  | 'approve_restrictions' | 'reject_restrictions' | 'override_approvals'
  | 'view_audit_logs' | 'system_settings' | 'manage_ai_policies' | 'manage_policies'
  | 'view_recruiter_analytics' | 'manage_integrations'
  // Legacy singular names (kept for backward compatibility)
  | 'create_job' | 'edit_job' | 'delete_job' | 'publish_job' | 'approve_job';

interface PermissionsContextType {
  permissions: Set<Permission>;
  hasPermission: (p: Permission) => boolean;
  hasAnyPermission: (ps: Permission[]) => boolean;
  loadPermissions: () => Promise<void>;
  clearPermissions: () => void;
  isLoaded: boolean;
}

const PermissionsContext = createContext<PermissionsContextType>({
  permissions: new Set(),
  hasPermission: () => false,
  hasAnyPermission: () => false,
  loadPermissions: async () => {},
  clearPermissions: () => {},
  isLoaded: false,
});

export const PermissionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [permissions, setPermissions] = useState<Set<Permission>>(new Set());
  const [isLoaded, setIsLoaded] = useState(false);

  const loadPermissions = useCallback(async () => {
    const token =
      sessionStorage.getItem('fluidjobs_token') ||
      localStorage.getItem('superadmin_token') ||
      localStorage.getItem('token');

    // SuperAdmin gets all permissions without fetching
    const userStr = sessionStorage.getItem('fluidjobs_user') || localStorage.getItem('superadmin') || '{}';
    try {
      const user = JSON.parse(userStr);
      if ((user.role || '').toLowerCase() === 'superadmin') {
        // SuperAdmin has everything — set a sentinel
        setPermissions(new Set(['__superadmin__' as Permission]));
        setIsLoaded(true);
        return;
      }
    } catch (_) {}

    if (!token) { setIsLoaded(true); return; }

    try {
      const res = await fetch(`${API_BASE}/api/auth/my-permissions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setPermissions(new Set(data.permissions as Permission[]));
      }
    } catch (_) {}
    setIsLoaded(true);
  }, []);

  const clearPermissions = useCallback(() => {
    setPermissions(new Set());
    setIsLoaded(false);
  }, []);

  const hasPermission = useCallback((p: Permission): boolean => {
    if (permissions.has('__superadmin__' as Permission)) return true;
    return permissions.has(p);
  }, [permissions]);

  const hasAnyPermission = useCallback((ps: Permission[]): boolean => {
    if (permissions.has('__superadmin__' as Permission)) return true;
    return ps.some(p => permissions.has(p));
  }, [permissions]);

  // Auto-load on mount if session exists
  useEffect(() => {
    const token = sessionStorage.getItem('fluidjobs_token') || localStorage.getItem('superadmin_token');
    if (token) loadPermissions();
    else setIsLoaded(true);
  }, [loadPermissions]);

  return (
    <PermissionsContext.Provider value={{ permissions, hasPermission, hasAnyPermission, loadPermissions, clearPermissions, isLoaded }}>
      {children}
    </PermissionsContext.Provider>
  );
};

export const usePermissions = () => useContext(PermissionsContext);
