// FluidJobs.ai Frontend
import React, { useState, useEffect } from 'react';
import { Analytics } from "@vercel/analytics/react";
import { PermissionsProvider } from './contexts/PermissionsContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { setToastInstance } from './utils/apiClient';
import { createBrowserRouter, createRoutesFromElements, Route, Navigate, RouterProvider, useNavigate } from 'react-router-dom';
import LoginPage from './pages/auth/LoginPage';
import CandidateRegistrationPage from './pages/auth/CandidateRegistrationPage';
import AcceptInvite from './pages/auth/AcceptInvite';
import ComingSoon from './components/ComingSoonPage';
import AuthCallback from './pages/AuthCallback';
import AccessRestricted from './pages/AccessRestricted';
import SuperAdminDashboard from './pages/super-admin/SuperAdminDashboard';
import SuperAdminDefaultView from './pages/super-admin/SuperAdminDefaultView';
import SuperAdminApprovals from './pages/super-admin/approvals/SuperAdminApprovals';
import EditAccount from './pages/super-admin/EditAccount';
import CandidateDashboard from './pages/candidate/CandidateDashboard';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminOverview from './pages/admin/views/AdminOverview';
import AdminJobs from './pages/admin/views/AdminJobs';
import AdminCreateJob from './pages/admin/views/AdminCreateJob';
import AdminCandidates from './pages/admin/views/AdminCandidates';
import AdminCreateCandidate from './pages/admin/views/AdminCreateCandidate';
import AdminSendInvite from './pages/admin/views/AdminSendInvite';
import AdminBulkImport from './pages/admin/views/AdminBulkImport';
import AdminAccounts from './pages/admin/views/AdminAccounts';
import AdminCreateAccount from './pages/admin/views/AdminCreateAccount';
import AdminSettings from './pages/admin/views/AdminSettings';
import AdminIntegrations from './pages/admin/views/AdminIntegrations';
import AdminProfileSettings from './pages/admin/views/AdminProfileSettings';
import AdminCreateUser from './pages/admin/views/AdminCreateUser';
import AdminApprovals from './pages/admin/views/AdminApprovals';
import AdminJobDashboard from './pages/admin/AdminJobDashboard';
import RecruitersDashboard from './pages/admin/RecruitersDashboard';
import PrivateRoute from './components/PrivateRoute';
import { NotificationProvider } from './contexts/NotificationContext';
import RoleRoute from './components/RoleRoute';
// Public Careers Pages
import JobListings from './pages/public-careers/JobListings';
import JobDetails from './pages/public-careers/JobDetails';
import JobListingsMobile from './pages/public-careers/mobile/JobListingsMobile';
import JobDetailsMobile from './pages/public-careers/mobile/JobDetailsMobile';
import { useDeviceType } from './hooks/useDeviceType';
import AIMentor from './components/new-dashboard/AIMentor';
import MobileBlock from './components/MobileBlock';
import './App.css';

// Detect mobile/tablet via user-agent and screen width
const isMobileDevice = (): boolean => {
  const ua = navigator.userAgent;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua);
  const isNarrow = window.innerWidth < 1024;
  return isMobileUA || isNarrow;
};

// Wrapper component to handle navigation logic that was previously in AppContent
const AppLayout: React.FC = () => {
  return (
    <>
      {/* 
        This is a placeholder layout if we need global providers or logic.
        The actual routing is handled by the RouterProvider now.
        UseOutlet or Outlet isn't needed here if defined in router elements.
      */}
    </>
  );
};

// We need to move the AppContent logic (handleNavigateTo...) into a wrapper component
// or handle it differently.
// The LoginPage uses these callbacks.
// Let's create a wrapper for LoginPage to provide these callbacks using hooks.

const LoginPageWrapper = () => {
  const navigate = useNavigate();
  const [showComingSoon, setShowComingSoon] = useState(false);

  const handleNavigateHome = () => {
    setShowComingSoon(false);
    navigate('/');
  };

  const handleNavigateToDashboard = () => {
    // Candidate dashboard is disabled — redirect unknown users to access-restricted
    navigate('/access-restricted');
  };

  const handleNavigateToAdminDashboard = () => {
    navigate('/company-dashboard');
  };

  const handleNavigateToComingSoon = () => {
    setShowComingSoon(true);
  };

  if (showComingSoon) {
    return <ComingSoon title="Coming Soon" />;
  }

  return (
    <LoginPage
      onNavigateHome={handleNavigateHome}
      onNavigateToDashboard={handleNavigateToDashboard}
      onNavigateToAdminDashboard={handleNavigateToAdminDashboard}
      onNavigateToComingSoon={handleNavigateToComingSoon}
    />
  );
};

// Public careers page wrappers — responsive desktop/mobile switching
const CareersPageWrapper = () => {
  const deviceType = useDeviceType();
  return deviceType === 'mobile' ? <JobListingsMobile /> : <JobListings />;
};

const CareersJobDetailWrapper = () => {
  const deviceType = useDeviceType();
  return deviceType === 'mobile' ? <JobDetailsMobile /> : <JobDetails />;
};

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      {/* Public Routes */}
      <Route path="/" element={<LoginPageWrapper />} />
      <Route path="/login" element={<LoginPageWrapper />} />

      {/* Public Careers Routes (no auth required) */}
      <Route path="/careers" element={<CareersPageWrapper />} />
      <Route path="/careers/job/:id" element={<CareersJobDetailWrapper />} />

      {/* Singular aliases for better UX */}
      <Route path="/career" element={<CareersPageWrapper />} />
      <Route path="/career/job/:id" element={<CareersJobDetailWrapper />} />

      {/* OAuth Callback Route */}
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/candidate-registration" element={<CandidateRegistrationPage />} />
      <Route path="/accept-invite" element={<AcceptInvite />} />

      {/* Access Restricted — shown to users without an account on the platform */}
      <Route path="/access-restricted" element={<AccessRestricted />} />

      {/* Public Dashboard Routes (temporarily) */}
      <Route path="/candidate-dashboard" element={<AccessRestricted />} />

      {/* All authenticated internal dashboard routes — require login */}
      <Route element={<PrivateRoute />}>

      {/* Super Admin Routes — only superadmin role */}
      <Route element={<RoleRoute allowedRoles={['SuperAdmin', 'superadmin']} />}>
      <Route path="/superadmin" element={<SuperAdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<SuperAdminDefaultView />} />

        {/* Approvals */}
        <Route path="approvals" element={<Navigate to="pending" replace />} />
        <Route path="approvals/:status" element={<SuperAdminApprovals />} />

        {/* Accounts */}
        <Route path="accounts" element={<SuperAdminDefaultView />} />
        <Route path="accounts/new" element={<SuperAdminDefaultView />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />

        {/* Jobs */}
        <Route path="jobs" element={<SuperAdminDefaultView />} />
        <Route path="jobs/new" element={<SuperAdminDefaultView />} />
        <Route path="jobs/:jobSlug/dashboard" element={<SuperAdminDefaultView />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<SuperAdminDefaultView />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<SuperAdminDefaultView />} />
        <Route path="jobs/:status" element={<SuperAdminDefaultView />} />

        {/* Candidates */}
        <Route path="candidates" element={<SuperAdminDefaultView />} />
        <Route path="candidates/new" element={<SuperAdminDefaultView />} />
        <Route path="candidates/new/invite" element={<SuperAdminDefaultView />} />
        <Route path="candidates/new/import" element={<SuperAdminDefaultView />} />
        <Route path="candidates/:candidateId" element={<SuperAdminDefaultView />} />

        {/* Users */}
        <Route path="users" element={<SuperAdminDefaultView />} />
        <Route path="users/new" element={<SuperAdminDefaultView />} />

        {/* Recruiters Analytics */}
        <Route path="recruiters" element={<RecruitersDashboard />} />

        {/* Settings */}
        <Route path="settings/*" element={<SuperAdminDefaultView />} />
        <Route path="profile" element={<SuperAdminDefaultView />} />

        {/* Legacy redirects */}
        <Route path="create-job" element={<Navigate to="/superadmin/jobs/new" replace />} />
        <Route path="create-user" element={<Navigate to="/superadmin/users/new" replace />} />
        <Route path="create-account" element={<Navigate to="/superadmin/accounts/new" replace />} />
        <Route path="create-candidate" element={<Navigate to="/superadmin/candidates/new" replace />} />
        <Route path="create-candidate/invite" element={<Navigate to="/superadmin/candidates/new/invite" replace />} />
        <Route path="create-candidate/import" element={<Navigate to="/superadmin/candidates/new/import" replace />} />
        <Route path="send-invitation" element={<Navigate to="/superadmin/candidates/new/invite" replace />} />
        <Route path="bulk-import" element={<Navigate to="/superadmin/candidates/new/import" replace />} />

        <Route path="*" element={<SuperAdminDefaultView />} />
      </Route>
      </Route>{/* end RoleRoute SuperAdmin */}

      {/* Admin Dashboard Routes — Admin role only */}
      <Route element={<RoleRoute allowedRoles={['Admin']} />}>
      <Route path="/admin-dashboard" element={<AdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />

        {/* Jobs Routes */}
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="jobs/:status" element={<AdminJobs />} />

        <Route path="create-job" element={<AdminCreateJob />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="candidates/:candidateId" element={<AdminCandidates />} />

        {/* Create Candidate Routes */}
        <Route path="create-candidate">
          <Route index element={<AdminCreateCandidate />} />
          <Route path="send-invitation" element={<AdminSendInvite />} />
          <Route path="bulk-import" element={<AdminBulkImport />} />
        </Route>

        {/* Candidate new-style URL aliases (matching superadmin pattern) */}
        <Route path="candidates/new" element={<AdminCreateCandidate />} />
        <Route path="candidates/new/invite" element={<AdminSendInvite />} />
        <Route path="candidates/new/import" element={<AdminBulkImport />} />

        <Route path="accounts" element={<AdminAccounts />} />
        <Route path="accounts/new" element={<AdminCreateAccount />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />
        <Route path="recruiters" element={<RecruitersDashboard />} />
        
        {/* Approvals Routes */}
        <Route path="approvals" element={<Navigate to="pending" replace />} />
        <Route path="approvals/:status" element={<AdminApprovals />} />
        
        {/* Job Dashboard Routes for Admin/Recruiter */}
        <Route path="jobs/:jobSlug/dashboard" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        {/* Legacy job dashboard URL pattern */}
        <Route path="jobs/job-dashboard/:jobSlug" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        
        <Route path="settings" element={<AdminSettings />} />
        <Route path="settings/user-management" element={<AdminSettings />} />
        <Route path="settings/integrations" element={<AdminIntegrations />} />
        <Route path="profile-settings" element={<AdminProfileSettings />} />
        <Route path="create-user" element={<AdminCreateUser />} />
        <Route path="ai-mentor" element={<AIMentor />} />

        {/* Legacy redirects */}
        <Route path="send-invitation" element={<Navigate to="/admin-dashboard/create-candidate/send-invitation" replace />} />
        <Route path="bulk-import" element={<Navigate to="/admin-dashboard/create-candidate/bulk-import" replace />} />
      </Route>
      </Route>{/* end RoleRoute Admin */}

      {/* Interviewer dashboard — Interviewer role only */}
      <Route element={<RoleRoute allowedRoles={['Interviewer']} />}>
      <Route path="/interviewer-dashboard" element={<AdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="jobs/:status" element={<AdminJobs />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="candidates/:candidateId" element={<AdminCandidates />} />
        <Route path="accounts" element={<AdminAccounts />} />
        <Route path="accounts/new" element={<AdminCreateAccount />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />
        <Route path="jobs/:jobSlug/dashboard" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        {/* Legacy job dashboard URL pattern */}
        <Route path="jobs/job-dashboard/:jobSlug" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="settings/*" element={<AdminSettings />} />
        <Route path="settings/integrations" element={<AdminIntegrations />} />
        <Route path="profile-settings" element={<AdminProfileSettings />} />
        <Route path="ai-mentor" element={<AIMentor />} />
      </Route>
      </Route>{/* end RoleRoute Interviewer */}

      {/* Recruiter dashboard — Recruiter role only */}
      <Route element={<RoleRoute allowedRoles={['Recruiter']} />}>
      <Route path="/recruiter-dashboard" element={<AdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="jobs/:status" element={<AdminJobs />} />
        <Route path="create-job" element={<AdminCreateJob />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="candidates/:candidateId" element={<AdminCandidates />} />
        <Route path="create-candidate">
          <Route index element={<AdminCreateCandidate />} />
          <Route path="send-invitation" element={<AdminSendInvite />} />
          <Route path="bulk-import" element={<AdminBulkImport />} />
        </Route>
        <Route path="candidates/new" element={<AdminCreateCandidate />} />
        <Route path="candidates/new/invite" element={<AdminSendInvite />} />
        <Route path="candidates/new/import" element={<AdminBulkImport />} />
        <Route path="accounts" element={<AdminAccounts />} />
        <Route path="accounts/new" element={<AdminCreateAccount />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />
        <Route path="approvals" element={<Navigate to="pending" replace />} />
        <Route path="approvals/:status" element={<AdminApprovals />} />
        <Route path="jobs/:jobSlug/dashboard" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        {/* Legacy job dashboard URL pattern */}
        <Route path="jobs/job-dashboard/:jobSlug" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="settings/*" element={<AdminSettings />} />
        <Route path="settings/integrations" element={<AdminIntegrations />} />
        <Route path="profile-settings" element={<AdminProfileSettings />} />
        <Route path="create-user" element={<AdminCreateUser />} />
        <Route path="ai-mentor" element={<AIMentor />} />
      </Route>
      </Route>{/* end RoleRoute Recruiter */}

      {/* Sales dashboard — Sales role only */}
      <Route element={<RoleRoute allowedRoles={['Sales']} />}>
      <Route path="/sales-dashboard" element={<AdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="jobs/:status" element={<AdminJobs />} />
        <Route path="create-job" element={<AdminCreateJob />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="candidates/:candidateId" element={<AdminCandidates />} />
        <Route path="create-candidate">
          <Route index element={<AdminCreateCandidate />} />
          <Route path="send-invitation" element={<AdminSendInvite />} />
          <Route path="bulk-import" element={<AdminBulkImport />} />
        </Route>
        <Route path="candidates/new" element={<AdminCreateCandidate />} />
        <Route path="candidates/new/invite" element={<AdminSendInvite />} />
        <Route path="candidates/new/import" element={<AdminBulkImport />} />
        <Route path="accounts" element={<AdminAccounts />} />
        <Route path="accounts/new" element={<AdminCreateAccount />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />
        <Route path="approvals" element={<Navigate to="pending" replace />} />
        <Route path="approvals/:status" element={<AdminApprovals />} />
        <Route path="jobs/:jobSlug/dashboard" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        {/* Legacy job dashboard URL pattern */}
        <Route path="jobs/job-dashboard/:jobSlug" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="settings/*" element={<AdminSettings />} />
        <Route path="settings/integrations" element={<AdminIntegrations />} />
        <Route path="profile-settings" element={<AdminProfileSettings />} />
        <Route path="create-user" element={<AdminCreateUser />} />
        <Route path="ai-mentor" element={<AIMentor />} />
      </Route>
      </Route>{/* end RoleRoute Sales */}

      {/* HR dashboard — HR role only */}
      <Route element={<RoleRoute allowedRoles={['HR']} />}>
      <Route path="/hr-dashboard" element={<AdminDashboard />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<AdminOverview />} />
        <Route path="jobs" element={<AdminJobs />} />
        <Route path="jobs/:status" element={<AdminJobs />} />
        <Route path="create-job" element={<AdminCreateJob />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="candidates/:candidateId" element={<AdminCandidates />} />
        <Route path="create-candidate">
          <Route index element={<AdminCreateCandidate />} />
          <Route path="send-invitation" element={<AdminSendInvite />} />
          <Route path="bulk-import" element={<AdminBulkImport />} />
        </Route>
        <Route path="candidates/new" element={<AdminCreateCandidate />} />
        <Route path="candidates/new/invite" element={<AdminSendInvite />} />
        <Route path="candidates/new/import" element={<AdminBulkImport />} />
        <Route path="accounts" element={<AdminAccounts />} />
        <Route path="accounts/new" element={<AdminCreateAccount />} />
        <Route path="accounts/edit/:accountId" element={<EditAccount />} />
        <Route path="approvals" element={<Navigate to="pending" replace />} />
        <Route path="approvals/:status" element={<AdminApprovals />} />
        <Route path="jobs/:jobSlug/dashboard" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/:jobSlug/dashboard/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        {/* Legacy job dashboard URL pattern */}
        <Route path="jobs/job-dashboard/:jobSlug" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/:view" element={<AdminJobDashboard />} />
        <Route path="jobs/job-dashboard/:jobSlug/candidate-tracker/:candidateId" element={<AdminJobDashboard />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="settings/*" element={<AdminSettings />} />
        <Route path="settings/integrations" element={<AdminIntegrations />} />
        <Route path="profile-settings" element={<AdminProfileSettings />} />
        <Route path="create-user" element={<AdminCreateUser />} />
        <Route path="ai-mentor" element={<AIMentor />} />
      </Route>
      </Route>{/* end RoleRoute HR */}

      </Route>{/* end PrivateRoute */}

      {/* Legacy Redirects */}
      <Route path="/super-admin" element={<Navigate to="/superadmin" replace />} />
      <Route path="/superadmin/dashboard" element={<Navigate to="/superadmin" replace />} />
      <Route path="/superadmin" element={<Navigate to="/superadmin" replace />} />
      <Route path="/superadmin/*" element={<Navigate to="/superadmin" replace />} />
      <Route path="/company-dashboard" element={<Navigate to="/admin-dashboard" replace />} />

      {/* Catch-all: redirect unknown routes to login */}
      <Route path="*" element={<Navigate to="/login" replace />} />

    </>
  )
);

function App() {
  const [isMobile] = React.useState(() => isMobileDevice());

  if (isMobile) {
    // On mobile, redirect to public careers page — but only if not already there
    const currentPath = window.location.pathname;
    const isOnCareers = currentPath.startsWith('/careers') || currentPath.startsWith('/career');
    if (!isOnCareers) {
      window.location.replace('/careers');
      return null;
    }
    // Already on careers — let the router handle it normally
  }

  return (
    <PermissionsProvider>
      <NotificationProvider>
        <ToastProvider>
          <AppWithToast />
          <Analytics />
        </ToastProvider>
      </NotificationProvider>
    </PermissionsProvider>
  );
}

// Wrapper component to initialize toast instance
const AppWithToast: React.FC = () => {
  const toast = useToast();
  
  useEffect(() => {
    setToastInstance(toast);
  }, [toast]);

  return <RouterProvider router={router} />;
};

export default App;

