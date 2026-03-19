import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { getSessionUser } from './PrivateRoute';

interface RoleRouteProps {
  allowedRoles: string[];
}

/**
 * Protects routes by role. Must be nested inside <PrivateRoute />.
 * Reads role from sessionStorage (regular users) or localStorage (superadmin).
 */
const RoleRoute: React.FC<RoleRouteProps> = ({ allowedRoles }) => {
  const session = getSessionUser();
  if (!session) return <Navigate to="/login" replace />;

  const role = (session.user?.role || '').toLowerCase();
  const allowed = allowedRoles.map(r => r.toLowerCase());

  if (!allowed.includes(role)) {
    // Redirect to their own dashboard instead of a generic unauthorized page
    const dashboardMap: Record<string, string> = {
      superadmin: '/superadmin-dashboard',
      admin: '/admin-dashboard',
      hr: '/hr-dashboard',
      recruiter: '/recruiter-dashboard',
      interviewer: '/interviewer-dashboard',
      sales: '/sales-dashboard',
    };
    const redirect = dashboardMap[role] || '/login';
    return <Navigate to={redirect} replace />;
  }

  return <Outlet />;
};

export default RoleRoute;
