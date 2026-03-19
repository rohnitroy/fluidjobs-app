import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';

/**
 * Checks if any valid session exists (regular user OR superadmin).
 * Regular users: sessionStorage only (fluidjobs_token + fluidjobs_user)
 * SuperAdmin: localStorage (superadmin_token + superadmin)
 */
export const getSessionUser = () => {
  // Regular user — sessionStorage only
  const token = sessionStorage.getItem('fluidjobs_token');
  const userStr = sessionStorage.getItem('fluidjobs_user');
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
