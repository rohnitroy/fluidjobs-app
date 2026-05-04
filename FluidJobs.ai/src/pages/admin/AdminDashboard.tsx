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

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-gray-50">
      <div className="flex flex-1 overflow-hidden h-screen">
        {/* Sidebar */}
        <div
          className="fixed left-0 top-0 bottom-0 bg-white border-r-0 flex flex-col transition-all duration-300 z-40"
          style={{
            width: isSidebarExpanded ? '256px' : '80px',
            boxShadow: '1px 0 3px 0 rgba(0, 0, 0, 0.1), 1px 0 2px -1px rgba(0, 0, 0, 0.1)'
          }}
          onMouseEnter={() => setIsSidebarExpanded(true)}
          onMouseLeave={() => setIsSidebarExpanded(false)}
        >
          {/* Logo Header */}
          <div className="flex items-center px-4 py-4 border-b border-gray-200">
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

          <nav className="flex-1 px-4 overflow-hidden mt-4">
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
              className={`w-full flex items-center ${isSidebarExpanded ? 'space-x-3' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/overview') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
            >
              <FileText size={20} className="flex-shrink-0" />
              {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Dashboard</span>}
            </button>

            {canViewAccounts && (
              <button
                onClick={() => navigate('accounts')}
                className={`w-full flex items-center ${isSidebarExpanded ? 'justify-between' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/accounts') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  }`}
              >
                <div className={`flex items-center ${isSidebarExpanded ? 'space-x-3' : ''}`}>
                  <Building2 size={20} className="flex-shrink-0" />
                  {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Accounts</span>}
                </div>
                {isSidebarExpanded && <span className="bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded-full">{accounts.length}</span>}
              </button>
            )}

            {canViewJobs && (
              <button
                onClick={() => navigate('jobs')}
                className={`w-full flex items-center ${isSidebarExpanded ? 'justify-between' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/jobs') && !isActive('/create-job') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  }`}
              >
                <div className={`flex items-center ${isSidebarExpanded ? 'space-x-3' : ''}`}>
                  <Briefcase size={20} className="flex-shrink-0" />
                  {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Jobs</span>}
                </div>
                {isSidebarExpanded && <span className="bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded-full">{activeJobs.length}</span>}
              </button>
            )}

            {canManageCandidates && (
              <button
                onClick={() => navigate('candidates')}
                className={`w-full flex items-center ${isSidebarExpanded ? 'space-x-3' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/candidates') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  }`}
              >
                <Users size={20} className="flex-shrink-0" />
                {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Candidates</span>}
              </button>
            )}

            <button
              onClick={() => navigate('ai-mentor')}
              className={`w-full flex items-center ${isSidebarExpanded ? 'space-x-3' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('ai-mentor') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
            >
              <Bot size={20} className="flex-shrink-0" />
              {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">AI Mentor</span>}
            </button>

            {/* Approvals - not shown to Interviewer */}
            {(['Recruiter', 'Admin', 'HR', 'Sales'].includes(normalizedRole)) && (
              <button
                onClick={() => navigate('approvals')}
                className={`w-full flex items-center ${isSidebarExpanded ? 'justify-between' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/approvals') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  }`}
              >
                <div className={`flex items-center ${isSidebarExpanded ? 'space-x-3' : ''}`}>
                  <CheckCircle size={20} className="flex-shrink-0" />
                  {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Approvals</span>}
                </div>
                {isSidebarExpanded && pendingApprovalsCount > 0 && (
                  <span className="bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-full">{pendingApprovalsCount}</span>
                )}
              </button>
            )}

            {/* Recruiters Analytics */}
            {(['Admin', 'SuperAdmin', 'Superadmin'].includes(normalizedRole) || userRole.toLowerCase() === 'superadmin') && (
              <button
                onClick={() => navigate('recruiters')}
                className={`w-full flex items-center ${isSidebarExpanded ? 'space-x-3' : 'justify-center'} px-4 py-3 rounded-lg mb-1 text-left transition-all ${isActive('/recruiters') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  }`}
              >
                <BarChart3 size={20} className="flex-shrink-0" />
                {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Recruiters Performance</span>}
              </button>
            )}
          </nav>

          {/* Settings Direct Navigation - Available for all roles (Integrations for everyone, User Management for admins) */}
          <div className="px-4 mb-4 settings-container" style={{ borderTop: '1px solid rgba(229, 231, 235, 0.8)', paddingTop: '16px', boxShadow: '0 -1px 3px 0 rgba(0, 0, 0, 0.05)' }}>
            <div className="relative">
              <button
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                className={`w-full flex items-center ${isSidebarExpanded ? 'space-x-3' : 'justify-center'} px-4 py-3 rounded-lg text-left transition-all ${
                  location.pathname.includes('/settings') ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                <Settings size={20} className="flex-shrink-0" />
                {isSidebarExpanded && <span className="text-sm font-medium whitespace-nowrap">Settings</span>}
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

          <div className="p-4 overflow-visible relative profile-container" style={{ borderTop: '1px solid rgba(229, 231, 235, 0.8)', boxShadow: '0 -1px 3px 0 rgba(0, 0, 0, 0.05)' }}>
            <div
              className={`flex items-center ${isSidebarExpanded ? 'justify-between' : 'justify-center'} cursor-pointer hover:opacity-90 transition`}
              onClick={() => setIsProfileOpen(!isProfileOpen)}
            >
              {isSidebarExpanded ? (
                <>
                  <div className="flex items-center space-x-3">
                    {profilePicture ? (
                      <img 
                        src={profilePicture} 
                        alt={admin.name || 'User'} 
                        className="w-10 h-10 rounded-lg object-cover"
                        onError={(e) => {
                          // Fallback to initials if image fails to load
                          e.currentTarget.style.display = 'none';
                          const nextSibling = e.currentTarget.nextElementSibling as HTMLElement | null;
                          if (nextSibling) {
                            nextSibling.style.display = 'flex';
                          }
                        }}
                      />
                    ) : null}
                    <div 
                      className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center text-white font-semibold"
                      style={{ display: profilePicture ? 'none' : 'flex' }}
                    >
                      {admin.name?.charAt(0) || 'A'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900 whitespace-nowrap">{admin.name || 'User'}</p>
                      <p className="text-xs text-blue-600">{admin.role || 'User'}</p>
                    </div>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); handleLogout(); }} className="text-red-500 hover:text-red-700">
                    <LogOut size={20} />
                  </button>
                </>
              ) : (
                <>
                  {profilePicture ? (
                    <img 
                      src={profilePicture} 
                      alt={admin.name || 'User'} 
                      className="w-10 h-10 rounded-lg object-cover"
                      onError={(e) => {
                        // Fallback to initials if image fails to load
                        e.currentTarget.style.display = 'none';
                        const nextSibling = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (nextSibling) {
                          nextSibling.style.display = 'flex';
                        }
                      }}
                    />
                  ) : null}
                  <div 
                    className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center text-white font-semibold"
                    style={{ display: profilePicture ? 'none' : 'flex' }}
                  >
                    {admin.name?.charAt(0) || 'A'}
                  </div>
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
          } flex flex-col overflow-hidden h-screen`}>

          {/* Breadcrumbs */}
          <div className="px-8 pt-6 pb-0 flex-shrink-0">
            <AdminBreadcrumbs />
          </div>

          <div className="flex-1 overflow-hidden flex flex-col min-h-0">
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
    </div>
  );
};

export default AdminDashboard;

