import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';

/**
 * Checks if any valid session exists (regular user OR superadmin).
 * Regular users: sessionStorage only (fluidjobs_token + fluidjobs_user)
 * SuperAdmin: localStorage (superadmin_token + superadmin)
 */
export const getSessionUser = () => {
  // Regular user — sessionStorage only
  let token = sessionStorage.getItem('fluidjobs_token');
  let userStr = sessionStorage.getItem('fluidjobs_user');

  // If sessionStorage is empty, check for OAuth backup in localStorage.
  // This handles the case where the user returns from Google OAuth and
  // sessionStorage was lost during the cross-origin navigation.
  if (!token || !userStr) {
    const backupToken = localStorage.getItem('fluidjobs_oauth_backup_token');
    const backupUser = localStorage.getItem('fluidjobs_oauth_backup_user');
    if (backupToken && backupUser) {
      sessionStorage.setItem('fluidjobs_token', backupToken);
      sessionStorage.setItem('fluidjobs_user', backupUser);
      localStorage.removeItem('fluidjobs_oauth_backup_token');
      localStorage.removeItem('fluidjobs_oauth_backup_user');
      token = backupToken;
      userStr = backupUser;
    }
  }

  if (token && userStr) {
    try {
      const user = JSON.parse(userStr);
      return { user, token, isSuperAdmin: false };
    } catch { /* fall through */ }
  }

  // SuperAdmin — localStorage only
  const saToken = localStorage.getItem('superadmin_token');
  const saStr = localStorage.getItem('superadmin');
  if (saToken && saStr) {
    try {
      const user = JSON.parse(saStr);
      return { user: { ...user, role: user.role || 'SuperAdmin' }, token: saToken, isSuperAdmin: true };
    } catch { /* fall through */ }
  }

  return null;
};

const PrivateRoute: React.FC = () => {
  const session = getSessionUser();
  if (!session) return <Navigate to="/login" replace />;
  return <Outlet />;
};

export default PrivateRoute;
