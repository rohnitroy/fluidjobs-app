import React from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * AccessRestricted
 *
 * Shown when a user tries to log in via Google OAuth but their email
 * is not registered in the FluidJobs.ai system as an internal user
 * (Admin, Recruiter, HR, Sales, etc.).
 *
 * The candidate-facing dashboard is currently not in service.
 * Users who need access should contact their administrator.
 */
const AccessRestricted: React.FC = () => {
  const navigate = useNavigate();

  const handleBack = () => {
    // Clear any partial session data left by the OAuth callback
    sessionStorage.removeItem('fluidjobs_token');
    sessionStorage.removeItem('fluidjobs_user');
    navigate('/login');
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{
        background: 'linear-gradient(135deg, rgba(255,255,255,0.8) 0%, rgba(199,220,255,0.6) 100%)',
      }}
    >
      <div className="max-w-md w-full mx-4">
        {/* Card */}
        <div className="bg-white rounded-2xl shadow-xl p-10 text-center">
          {/* Logo */}
          <div className="flex items-center justify-center gap-2 mb-8">
            <img
              src="/images/FLuid Live Icon light theme.png"
              alt="FluidJobs.ai"
              className="h-10 w-10 object-contain"
            />
            <span className="text-xl font-bold text-blue-600">FluidJobs.ai</span>
          </div>

          {/* Lock icon */}
          <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-10 w-10 text-blue-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>

          {/* Title */}
          <h1 className="text-2xl font-bold text-gray-900 mb-3">Access Restricted</h1>

          {/* Message */}
          <p className="text-gray-500 text-sm leading-relaxed mb-2">
            Your account is not set up for this platform yet.
          </p>
          <p className="text-gray-500 text-sm leading-relaxed mb-8">
            If you are part of a company using FluidJobs.ai, please ask your{' '}
            <span className="font-medium text-gray-700">Administrator</span> to invite you
            or create your account.
          </p>

          {/* Back button */}
          <button
            onClick={handleBack}
            className="w-full py-3 px-6 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors duration-200 shadow-md"
          >
            Back to Login
          </button>

          {/* Help line */}
          <p className="mt-6 text-xs text-gray-400">
            Need help? Contact your company administrator.
          </p>
        </div>
      </div>
    </div>
  );
};

export default AccessRestricted;
