import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const AuthCallback: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const role = params.get('role') || 'Candidate';

    if (token) {
      try {
        sessionStorage.setItem('fluidjobs_token', token);

        let user: { id: string; email: string; name: string; role: string; profile_picture?: string | null } = {
          id: 'oauth-user',
          email: 'oauth@user.com',
          name: 'OAuth User',
          role: role
        };

        try {
          const decodedToken = JSON.parse(atob(token.split('.')[1]));
          user = {
            id: decodedToken.candidateId || decodedToken.id || 'oauth-user',
            email: decodedToken.email || 'oauth@user.com',
            name: decodedToken.name || decodedToken.fullName || 'OAuth User',
            role: decodedToken.role || role,
            profile_picture: decodedToken.profile_picture || decodedToken.profilePicture || null
          };
        } catch {
          // Use defaults if token decode fails
        }

        sessionStorage.setItem('fluidjobs_user', JSON.stringify(user));

        // Fetch latest profile from backend to get profile_picture (async, non-blocking)
        (async () => {
          try {
            const profileRes = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/me`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            if (profileRes.ok) {
              const profileData = await profileRes.json();
              const enrichedUser = {
                ...user,
                profile_picture: profileData.profile_picture || profileData.user?.profile_picture || user.profile_picture || null,
                name: profileData.name || profileData.user?.name || user.name
              };
              sessionStorage.setItem('fluidjobs_user', JSON.stringify(enrichedUser));
              if (enrichedUser.role === 'SuperAdmin') {
                localStorage.setItem('superadmin', JSON.stringify(enrichedUser));
              }
            }
          } catch (_) { /* non-fatal */ }
        })();

        // Candidate Dashboard is DISABLED — only internal roles get access
        const internalRoles = ['SuperAdmin', 'Admin', 'HR', 'Sales', 'Recruiter', 'Interviewer'];
        if (internalRoles.includes(user.role)) {
          let dashboardPath = '/admin-dashboard';
          if (user.role === 'SuperAdmin') dashboardPath = '/superadmin-dashboard';
          else if (user.role === 'Recruiter') dashboardPath = '/recruiter-dashboard';
          else if (user.role === 'Interviewer') dashboardPath = '/interviewer-dashboard';
          else if (user.role === 'HR') dashboardPath = '/hr-dashboard';
          else if (user.role === 'Sales') dashboardPath = '/sales-dashboard';

          window.location.href = dashboardPath;
        } else {
          sessionStorage.removeItem('fluidjobs_token');
          sessionStorage.removeItem('fluidjobs_user');
          window.location.href = '/access-restricted';
        }
      } catch (error) {
        console.error('Auth callback error:', error);
        sessionStorage.removeItem('fluidjobs_token');
        sessionStorage.removeItem('fluidjobs_user');
        window.location.href = '/access-restricted';
      }
    } else {
      navigate('/login?error=no_token');
    }
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, rgba(255, 255, 255, 0) 0%, rgba(199, 220, 255, 1) 100%)' }}>
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-lg font-medium text-gray-700">Completing authentication...</p>
      </div>
    </div>
  );
};

export default AuthCallback;
