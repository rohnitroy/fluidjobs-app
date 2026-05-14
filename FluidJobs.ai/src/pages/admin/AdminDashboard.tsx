import React, { useState, useEffect } from 'react';
import { useNavigate, Outlet, useLocation } from 'react-router-dom';
import axios from 'axios';
import { Users, FileText, Settings, LogOut, Check, Plus, Briefcase, Mail, User, Building2, BarChart3, CheckCircle, Bot } from 'lucide-react';
import AdminBreadcrumbs from '../../components/admin/AdminBreadcrumbs';
import { DateFilterDropdown } from '../../components/DateFilterDropdown';
import SuccessModal from '../../components/SuccessModal';
import ErrorModal from '../../components/ErrorModal';
import { useCurrentUser } from '../../hooks/useCurrentUser';

const AdminDashboard: React.FC = () => {
  const { user: adminLive, profilePicture } = useCurrentUser();
  const admin = adminLive || JSON.parse(sessionStorage.getItem('fluidjobs_user') || '{}');
  const navigate = useNavigate();
  const location = useLocation();

  // Guard: redirect to login if no session
  useEffect(() => {
    const token = sessionStorage.getItem('fluidjobs_token');
    const user = sessionStorage.getItem('fluidjobs_user');
    if (!token || !user) {
      navigate('/login', { replace: true });
    }
  }, []);

  const [stats, setStats] = useState({ active_jobs: 0, active_candidates: 0, jobs_change: 0, candidates_change: 0 });
  const [activeJobs, setActiveJobs] = useState<any[]>([]);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isNewDropdownOpen, setIsNewDropdownOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [jobSearchQuery, setJobSearchQuery] = useState('');
  const [showJobFilters, setShowJobFilters] = useState(false);
  const [jobTab, setJobTab] = useState('all');
  const [dashboardDateRange, setDashboardDateRange] = useState({ start: '', end: '' });
  const [accounts, setAccounts] = useState<any[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);

  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  // Role-based access control
  const userRole = admin.role || 'User';
  
  // Normalize role - handle special cases like HR (all caps)
  const normalizeRole = (role: string): string => {
    const upperRole = role.toUpperCase();
    // Special cases that should remain all caps
    if (upperRole === 'HR') return 'HR';
    // Standard capitalization for other roles
    return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
  };
  
  const normalizedRole = normalizeRole(userRole);
  
  // Get the base dashboard path from current location
  const getDashboardBasePath = () => {
    const path = location.pathname;
    if (path.includes('/hr-dashboard')) return '/hr-dashboard';
    if (path.includes('/sales-dashboard')) return '/sales-dashboard';
    if (path.includes('/recruiter-dashboard')) return '/recruiter-dashboard';
    if (path.includes('/interviewer-dashboard')) return '/interviewer-dashboard';
    return '/admin-dashboard'; // default
  };
  
  const dashboardBasePath = getDashboardBasePath();
  
  // Permission-based access control (checks actual user permissions from database)
  // Admin role gets full access by default â€” permissions are additive for lower roles
  const isAdminRole = normalizedRole === 'Admin';
  const canCreateJobs = isAdminRole || userPermissions.includes('create_job') || ['Recruiter', 'Sales'].includes(normalizedRole);
  const canManageUsers = isAdminRole || userPermissions.includes('create_users');
  const canViewPermissions = isAdminRole || userPermissions.includes('manage_permissions') || userPermissions.includes('view_users');
  const canViewAccounts = isAdminRole || userPermissions.includes('view_accounts');
  const canManageCandidates = isAdminRole || userPermissions.includes('create_candidates') || userPermissions.includes('edit_candidates') || userPermissions.includes('view_candidates') || userPermissions.includes('manage_candidates') || ['Recruiter', 'HR'].includes(normalizedRole);
  const canViewJobs = isAdminRole || userPermissions.includes('view_jobs') || ['Recruiter', 'Sales', 'HR', 'Interviewer'].includes(normalizedRole);
  const canSendInvites = isAdminRole || userPermissions.includes('send_invites') || ['Recruiter', 'HR'].includes(normalizedRole);
  const canBulkImport = isAdminRole || userPermissions.includes('bulk_import') || ['Recruiter', 'HR'].includes(normalizedRole);

  const handleStatsUpdate = (updatedStats: any) => {
    setStats(updatedStats);
  };

  const handleAccountsUpdate = (updatedAccounts: any[]) => {
    setAccounts(updatedAccounts);
  };

  const fetchStats = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      let url = `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/stats`;
      if (dashboardDateRange.start && dashboardDateRange.end) {
        url += `?startDate=${dashboardDateRange.start}&endDate=${dashboardDateRange.end}`;
      }
      const response = await axios.get<typeof stats>(url, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchJobs = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      const response = await axios.get<{ success: boolean, jobs: any[] }>(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/list`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (response.data.success) {
        setJobs(response.data.jobs);
      }
    } catch (error) {
      console.error('Error fetching jobs:', error);
    }
  };

  const fetchActiveJobs = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      const response = await axios.get<{ success: boolean, jobs: any[] }>(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/jobs-enhanced/active`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (response.data.success) {
        setActiveJobs(response.data.jobs || []);
      }
    } catch (error) {
      console.error('Error fetching active jobs:', error);
    }
  };

  const fetchUserPermissions = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      if (!token) return;

      const response = await axios.get<{ permissions: string[] }>(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/my-permissions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      setUserPermissions(response.data.permissions);
    } catch (error) {
      console.error('Error fetching permissions:', error);
      setUserPermissions([]);
    }
  };

  const fetchAccounts = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      if (!token) return;

      const response = await axios.get<any[]>(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/auth/my-accounts`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      setAccounts(response.data);
    } catch (error) {
      console.error('Error fetching accounts:', error);
      setAccounts([]);
    }
  };

  const fetchPendingApprovals = async () => {
    try {
      const token = sessionStorage.getItem('fluidjobs_token');
      if (!token) return;
      // Use superadmin edit-requests endpoint â€” count pending items
      const response = await axios.get<any>(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/superadmin/edit-requests?status=pending`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const items = Array.isArray(response.data) ? response.data : [];
      setPendingApprovalsCount(items.length);
    } catch {
      setPendingApprovalsCount(0);
    }
  };

  useEffect(() => {
    if (location.pathname === '/admin-dashboard/overview') {
      fetchStats();
    }
  }, [dashboardDateRange, location.pathname]);

  useEffect(() => {
    const initializeDashboard = async () => {
      setIsInitialLoading(true);
      await fetchUserPermissions(); // Fetch permissions first
      fetchStats();
      fetchAccounts();
      fetchJobs();
      fetchActiveJobs();
      fetchPendingApprovals();
      setIsInitialLoading(false);
    };

    initializeDashboard();

    // Re-fetch jobs when status changes (e.g. from JobSettings)
    const handleJobStatusChanged = () => {
      fetchJobs();
      fetchActiveJobs();
    };
    window.addEventListener('jobStatusChanged', handleJobStatusChanged);
    return () => window.removeEventListener('jobStatusChanged', handleJobStatusChanged);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('superadmin_token');
    localStorage.removeItem('superadmin');
    sessionStorage.removeItem('fluidjobs_token');
    sessionStorage.removeItem('fluidjobs_user');
    sessionStorage.clear();
    navigate('/');
  };

  const isActive = (path: string) => location.pathname.includes(path);

  // Tooltip component for collapsed state
  const Tooltip: React.FC<{ text: string; show: boolean }> = ({ text, show }) => {
    if (!show || isSidebarExpanded) return null;
    return (
      <div 
        className="absolute left-full ml-2 px-2.5 py-1.5 bg-[#2563EB] text-white text-xs font-medium rounded-md whitespace-nowrap pointer-events-none shadow-lg"
        style={{
          opacity: show ? 1 : 0,
          transform: show ? 'translateX(0)' : 'translateX(4px)',
          transition: 'opacity 150ms ease-in-out, transform 150ms ease-in-out',
          zIndex: 9999
        }}
      >
        {text}
      </div>
    );
  };

  const navItemClass = (path: string) => {
    if (!isSidebarExpanded) {
      return `
        group relative flex items-center justify-center
        w-11 h-11 rounded-xl mx-auto my-1.5
        transition-all duration-200 ease-in-out
        ${isActive(path) 
          ? 'bg-[#1D4ED8] text-white shadow-[0_4px_10px_rgba(37,99,235,0.25)] before:absolute before:-left-2 before:top-1/2 before:-translate-y-1/2 before:w-[3px] before:h-5 before:bg-[#2563EB] before:rounded-r' 
          : 'bg-transparent text-gray-600 hover:bg-[#2563EB] hover:text-white hover:shadow-[0_4px_10px_rgba(37,99,235,0.25)] hover:scale-[1.03]'
        }
      `;
    }
    return `w-full flex items-center space-x-3 px-4 py-3 rounded-xl mb-1.5 text-left transition-all duration-200 ease-in-out ${
      isActive(path) ? 'bg-[#2563EB] text-white shadow-lg shadow-blue-500/20' : 'text-gray-700 hover:bg-[#2563EB] hover:text-white hover:shadow-md hover:shadow-blue-500/10'
    }`;
  };

  const badgeClass = (count: number) => `
    absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center
    text-[10px] font-bold rounded-full transition-all duration-200
    ${count > 0 ? 'bg-blue-600 text-white' : 'hidden'}
  `;

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Sidebar */}
      <div
        className="fixed left-0 top-0 bottom-0 bg-white border-r-0 flex flex-col transition-all duration-300 z-40"
        style={{
          width: isSidebarExpanded ? '256px' : '80px',
          boxShadow: '1px 0 3px 0 rgba(0, 0, 0, 0.1), 1px 0 2px -1px rgba(0, 0, 0, 0.1)'
        }}
        onMouseLeave={() => {
          setIsSidebarExpanded(false);
          setHoveredItem(null);
        }}
      >
          {/* Logo Header - Expand on hover */}
          <div 
            className="flex items-center px-4 py-4 border-b border-gray-200"
            onMouseEnter={() => setIsSidebarExpanded(true)}
          >
            <img
              src="/images/FLuid Live Icon light theme.png"
              alt="FluidJobs.ai Logo"
              className="object-contain flex-shrink-0"
              style={{ width: '2.5rem', height: '2.5rem' }}
            />
            {isSidebarExpanded && (
              <span className="ml-3 text-lg font-bold tracking-wide whitespace-nowrap" style={{ color: 'rgba(66, 133, 244, 1)', fontFamily: "'Inter', 'Segoe UI', sans-serif", letterSpacing: '0.01em' }}>
                fluidjobs.ai
              </span>
            )}
          </div>

          <nav 
            className="flex-1 px-4 overflow-hidden mt-4"
            onMouseEnter={() => setIsSidebarExpanded(true)}
          >
            {/* New Button with Dropdown - Only show if user has any create permissions */}
            {(canCreateJobs || canSendInvites || canBulkImport || canManageUsers || canManageCandidates) && (
              <div className="relative mb-3 new-dropdown-container">
                <button
                  onClick={() => setIsNewDropdownOpen(!isNewDropdownOpen)}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-blue-600 text-white rounded-lg shadow-md hover:bg-blue-700 transition-all duration-200"
                >
                  <Plus size={20} className="flex-shrink-0" />
                  {isSidebarExpanded && <span className="text-sm font-semibold whitespace-nowrap">Create</span>}
                </button>

                {isSidebarExpanded && isNewDropdownOpen && (
                  <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsNewDropdownOpen(false)} />
                  <div className="absolute top-full left-0 w-full mt-2 bg-white rounded-lg shadow-2xl overflow-hidden z-20 border border-gray-200">
                    <nav className="p-2">
                      {canCreateJobs && (
                        <button
                          onClick={() => {
                            navigate('create-job');
                            setIsNewDropdownOpen(false);
                          }}
                          className="w-full flex items-center space-x-3 p-3 rounded-lg text-gray-700 hover:bg-blue-50 transition text-left"
                        >
                          <Briefcase size={18} />
                          <span className="text-sm font-medium">Create Job</span>
                        </button>
                      )}
                      {(canSendInvites || canBulkImport || canManageCandidates) && !['Sales', 'Interviewer'].includes(normalizedRole) && (
                        <button
                          onClick={() => {
                            navigate('create-candidate');
                            setIsNewDropdownOpen(false);
                          }}
                          className="w-full flex items-center space-x-3 p-3 rounded-lg text-gray-700 hover:bg-blue-50 transition text-left"
                        >
                          <User size={18} />
                          <span className="text-sm font-medium">Create Candidate</span>
                        </button>
                      )}
                      {canManageUsers && (
                        <button
                          onClick={() => {
                            navigate('settings/user-management');
                            setIsNewDropdownOpen(false);
                          }}
                          className="w-full flex items-center space-x-3 p-3 rounded-lg text-gray-700 hover:bg-blue-50 transition text-left"
                        >
                          <Users size={18} />
                          <span className="text-sm font-medium">Create User</span>
                        </button>
                      )}
                    </nav>
                  </div>
                  </>
                )}
              </div>
            )}

            {/* Separator line - Only show if Create button is visible */}
            {(canCreateJobs || canSendInvites || canBulkImport || canManageUsers || canManageCandidates) && (
              <div className="-mx-4 mb-3" style={{ borderTop: '1px solid rgba(229, 231, 235, 0.8)', paddingTop: '16px', boxShadow: '0 -1px 3px 0 rgba(0, 0, 0, 0.05)' }}></div>
            )}

            <button
              onClick={() => navigate('overview')}
              className={navItemClass('/overview')}
              onMouseEnter={() => setHoveredItem('dashboard')}
              onMouseLeave={() => setHoveredItem(null)}
            >
              {!isSidebarExpanded ? (
                <>
                  <FileText size={20} className="flex-shrink-0" />
                  <Tooltip text="Dashboard" show={hoveredItem === 'dashboard'} />
                </>
              ) : (
                <>
                  <FileText size={20} className="flex-shrink-0" />
                  <span className="text-sm font-medium whitespace-nowrap">Dashboard</span>
                </>
              )}
            </button>

            {canViewAccounts && (
              <button
                onClick={() => navigate('accounts')}
                className={navItemClass('/accounts')}
                onMouseEnter={() => setHoveredItem('accounts')}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {!isSidebarExpanded ? (
                  <>
                    <div className="relative">
                      <Building2 size={20} className="flex-shrink-0" />
                      {accounts.length > 0 && (
                        <span className={badgeClass(accounts.length)}>
                          {accounts.length}
                        </span>
                      )}
                    </div>
                    <Tooltip text="Accounts" show={hoveredItem === 'accounts'} />
                  </>
                ) : (
                  <>
                    <Building2 size={20} className="flex-shrink-0" />
                    <span className="text-sm font-medium whitespace-nowrap">Accounts</span>
                    <span className="bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded-full">{accounts.length}</span>
                  </>
                )}
              </button>
            )}

            {canViewJobs && (
              <button
                onClick={() => navigate('jobs')}
                className={navItemClass('/jobs')}
                onMouseEnter={() => setHoveredItem('jobs')}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {!isSidebarExpanded ? (
                  <>
                    <div className="relative">
                      <Briefcase size={20} className="flex-shrink-0" />
                      {activeJobs.length > 0 && (
                        <span className={badgeClass(activeJobs.length)}>
                          {activeJobs.length}
                        </span>
                      )}
                    </div>
                    <Tooltip text="Jobs" show={hoveredItem === 'jobs'} />
                  </>
                ) : (
                  <>
                    <Briefcase size={20} className="flex-shrink-0" />
                    <span className="text-sm font-medium whitespace-nowrap">Jobs</span>
                    <span className="bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded-full">{activeJobs.length}</span>
                  </>
                )}
              </button>
            )}

            {canManageCandidates && (
              <button
                onClick={() => navigate('candidates')}
                className={navItemClass('/candidates')}
                onMouseEnter={() => setHoveredItem('candidates')}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {!isSidebarExpanded ? (
                  <>
                    <Users size={20} className="flex-shrink-0" />
                    <Tooltip text="Candidates" show={hoveredItem === 'candidates'} />
                  </>
                ) : (
                  <>
                    <Users size={20} className="flex-shrink-0" />
                    <span className="text-sm font-medium whitespace-nowrap">Candidates</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={() => navigate('ai-mentor')}
              className={navItemClass('ai-mentor')}
              onMouseEnter={() => setHoveredItem('ai-mentor')}
              onMouseLeave={() => setHoveredItem(null)}
            >
              {!isSidebarExpanded ? (
                <>
                  <Bot size={20} className="flex-shrink-0" />
                  <Tooltip text="AI Mentor" show={hoveredItem === 'ai-mentor'} />
                </>
              ) : (
                <>
                  <Bot size={20} className="flex-shrink-0" />
                  <span className="text-sm font-medium whitespace-nowrap">AI Mentor</span>
                </>
              )}
            </button>

            {/* Approvals - not shown to Interviewer */}
            {(['Recruiter', 'Admin', 'HR', 'Sales'].includes(normalizedRole)) && (
              <button
                onClick={() => navigate('approvals')}
                className={navItemClass('/approvals')}
                onMouseEnter={() => setHoveredItem('approvals')}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {!isSidebarExpanded ? (
                  <>
                    <div className="relative">
                      <CheckCircle size={20} className="flex-shrink-0" />
                      {pendingApprovalsCount > 0 && (
                        <span className={badgeClass(pendingApprovalsCount)}>
                          {pendingApprovalsCount}
                        </span>
                      )}
                    </div>
                    <Tooltip text="Approvals" show={hoveredItem === 'approvals'} />
                  </>
                ) : (
                  <>
                    <CheckCircle size={20} className="flex-shrink-0" />
                    <span className="text-sm font-medium whitespace-nowrap">Approvals</span>
                    {pendingApprovalsCount > 0 && (
                      <span className="bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-full">{pendingApprovalsCount}</span>
                    )}
                  </>
                )}
              </button>
            )}

            {/* Recruiters Analytics */}
            {(['Admin', 'SuperAdmin', 'Superadmin'].includes(normalizedRole) || userRole.toLowerCase() === 'superadmin') && (
              <button
                onClick={() => navigate('recruiters')}
                className={navItemClass('/recruiters')}
                onMouseEnter={() => setHoveredItem('recruiters')}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {!isSidebarExpanded ? (
                  <>
                    <BarChart3 size={20} className="flex-shrink-0" />
                    <Tooltip text="Recruiters Performance" show={hoveredItem === 'recruiters'} />
                  </>
                ) : (
                  <>
                    <BarChart3 size={20} className="flex-shrink-0" />
                    <span className="text-sm font-medium whitespace-nowrap">Recruiters Performance</span>
                  </>
                )}
              </button>
            )}
          </nav>

          {/* Settings Direct Navigation - Available for all roles (Integrations for everyone, User Management for admins) */}
          <div 
            className="px-4 mb-4 settings-container" 
            style={{ borderTop: '1px solid rgba(229, 231, 235, 0.8)', paddingTop: '16px', boxShadow: '0 -1px 3px 0 rgba(0, 0, 0, 0.05)' }}
            onMouseEnter={() => setIsSidebarExpanded(true)}
          >
            <div className="relative">
              <button
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                onMouseEnter={() => setHoveredItem('settings')}
                onMouseLeave={() => setHoveredItem(null)}
                className={
                  !isSidebarExpanded 
                    ? `group relative flex items-center justify-center
                       w-11 h-11 rounded-xl mx-auto my-1.5
                       transition-all duration-200 ease-in-out
                       ${location.pathname.includes('/settings') 
                           ? 'bg-[#1D4ED8] text-white shadow-[0_4px_10px_rgba(37,99,235,0.25)] before:absolute before:-left-2 before:top-1/2 before:-translate-y-1/2 before:w-[3px] before:h-5 before:bg-[#2563EB] before:rounded-r' 
                           : 'bg-transparent text-gray-600 hover:bg-[#2563EB] hover:text-white hover:shadow-[0_4px_10px_rgba(37,99,235,0.25)] hover:scale-[1.03]'
                       }`
                    : `group w-full flex items-center justify-start px-3 py-2.5 rounded-xl text-left transition-all duration-200 ease-in-out ${
                        location.pathname.includes('/settings') ? 'bg-[#2563EB] text-white shadow-lg shadow-blue-500/20' : 'text-gray-700 hover:bg-[#2563EB] hover:text-white hover:shadow-md hover:shadow-blue-500/10'
                      }`
                }
              >
                {!isSidebarExpanded ? (
                  <>
                    <Settings size={20} className="flex-shrink-0" />
                    <Tooltip text="Settings" show={hoveredItem === 'settings'} />
                  </>
                ) : (
                  <>
                    <Settings size={20} className="flex-shrink-0" />
                    <span className="ml-3 text-sm font-medium whitespace-nowrap">Settings</span>
                  </>
                )}
              </button>

              {isSidebarExpanded && isSettingsOpen && (
                <>
                <div className="fixed inset-0 z-10" onClick={() => setIsSettingsOpen(false)} />
                <div className="absolute bottom-full left-0 right-0 mb-2 bg-white rounded-2xl shadow-2xl overflow-hidden z-20 border border-gray-200">
                  <div className="p-2">
                    <button
                      onClick={() => {
                        navigate('settings/integrations');
                        setIsSettingsOpen(false);
                      }}
                      className="w-full flex items-center space-x-3 p-3 rounded-lg text-gray-700 hover:bg-blue-50 transition text-left"
                      >
                      <Mail size={18} />
                      <span className="text-sm font-medium">Integrations</span>
                    </button>
                    {canManageUsers && (
                      <button
                        onClick={() => {
                          navigate('settings/user-management');
                          setIsSettingsOpen(false);
                        }}
                        className="w-full flex items-center space-x-3 p-3 rounded-lg text-gray-700 hover:bg-blue-50 transition text-left"
                      >
                        <Users size={18} />
                        <span className="text-sm font-medium">User Management</span>
                      </button>
                    )}
                  </div>
                </div>
                </>
              )}
            </div>
          </div>

          <div 
            className="p-4 overflow-visible relative profile-container" 
            onMouseEnter={() => setIsSidebarExpanded(true)}
          >
            <div
              className={
                !isSidebarExpanded
                  ? `relative flex items-center justify-center
                     w-12 h-12 rounded-[14px] mx-auto
                     bg-[#2563EB] cursor-pointer
                     shadow-[0_6px_14px_rgba(37,99,235,0.25)]
                     transition-all duration-200 ease-in-out
                     hover:scale-105`
                  : `flex items-center justify-between 
                     cursor-pointer transition-all duration-200
                     bg-[#2563EB] rounded-xl p-3 shadow-lg shadow-blue-500/20
                     hover:bg-[#1D4ED8]`
              }
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              onMouseEnter={() => setHoveredItem('profile')}
              onMouseLeave={() => setHoveredItem(null)}
            >
              {isSidebarExpanded ? (
                <>
                  <div className="flex items-center space-x-3">
                    {profilePicture ? (
                      <img 
                        src={profilePicture} 
                        alt={admin.name || 'User'} 
                        className="w-8 h-8 rounded-[10px] object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          const nextSibling = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (nextSibling) {
                            nextSibling.style.display = 'flex';
                          }
                        }}
                      />
                    ) : null}
                    <div 
                      className="w-8 h-8 bg-white/20 rounded-[10px] flex items-center justify-center text-white font-semibold text-sm"
                      style={{ display: profilePicture ? 'none' : 'flex' }}
                    >
                      {admin.name?.charAt(0) || 'A'}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white whitespace-nowrap">{admin.name || 'User'}</p>
                      <p className="text-xs text-blue-200">{admin.role || 'User'}</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLogout();
                    }}
                    className="text-white hover:text-blue-100 transition-colors"
                  >
                    <LogOut size={20} />
                  </button>
                </>
              ) : (
                <>
                  {profilePicture ? (
                    <img 
                      src={profilePicture} 
                      alt={admin.name || 'User'} 
                      className="w-8 h-8 rounded-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        const nextSibling = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (nextSibling) {
                          nextSibling.style.display = 'flex';
                        }
                      }}
                    />
                  ) : null}
                  <div 
                    className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center text-white font-semibold text-sm"
                    style={{ display: profilePicture ? 'none' : 'flex' }}
                  >
                    {admin.name?.charAt(0) || 'A'}
                  </div>
                  <div className="absolute bottom-0 right-0 w-2 h-2 bg-[#22C55E] rounded-full border-2 border-white"></div>
                  <Tooltip text="Profile & Logout" show={hoveredItem === 'profile'} />
                </>
              )}
            </div>

            {isSidebarExpanded && isProfileOpen && (
              <>
              <div className="fixed inset-0 z-10" onClick={() => setIsProfileOpen(false)} />
              <div className="absolute bottom-20 left-4 right-4 mb-2 bg-white rounded-2xl shadow-2xl overflow-hidden z-20 border border-gray-200">
                <div className="p-6 space-y-3">
                  <div>
                    <span className="font-semibold text-blue-600">Role: </span>
                    <span className="text-gray-900">{admin.role || 'User'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-blue-600">Email: </span>
                    <span className="text-gray-900">{admin.email || 'admin@fluidjobs.ai'}</span>
                  </div>
                  <button
                    onClick={() => {
                      navigate('profile-settings');
                      setIsProfileOpen(false);
                    }}
                    className="w-full mt-3 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition"
                  >
                    Edit Profile
                  </button>
                </div>
              </div>
              </>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className={`flex-1 transition-all duration-300 ${isSidebarExpanded ? 'ml-64' : 'ml-20'
          } flex flex-col h-screen`}>

          {/* Breadcrumbs - Fixed */}
          <div className="flex-shrink-0 px-8 pt-6 pb-4 bg-gray-50">
            <AdminBreadcrumbs />
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden">
            <Outlet context={{
              handleTabChange: (tab: string) => navigate(tab),
              handleAccountsUpdate,
              handleStatsUpdate,
              dashboardDateRange,
              setDashboardDateRange,
              admin,
              jobs,
              fetchJobs,
              activeJobs,
              accounts,
              jobSearchQuery,
              setJobSearchQuery,
              showJobFilters,
              setShowJobFilters,
              jobTab,
              setJobTab
            }} />
          </div>

        </div>
    </div>
  );
};

export default AdminDashboard;

