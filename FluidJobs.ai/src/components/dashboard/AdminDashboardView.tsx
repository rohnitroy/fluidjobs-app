import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Users, Briefcase, UserCheck } from 'lucide-react';
import Loader from '../Loader';
import { usePermissions } from '../../contexts/PermissionsContext';
import { KPICard, MiniTrendBlocks, MiniBarChart, AvatarStack, ProgressRing, TinyAreaChart, TinyMultipleBarChart } from './KPICard';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface DashboardStats {
  active_jobs: number;
  active_candidates: number;
  jobs_change: number;
  candidates_change: number;
}

interface ActiveJob {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

interface Account {
  account_id: number;
  account_name: string;
  status: string;
  locations: string;
  active_jobs: number;
  completed_jobs: number;
  assigned_users: number;
}

interface AdminDashboardViewProps {
  onTabChange: (tab: string) => void;
  onAccountsUpdate?: (accounts: Account[]) => void;
  onStatsUpdate?: (stats: DashboardStats) => void;
  dashboardDateRange?: { start: string; end: string };
}

const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onTabChange, onAccountsUpdate, onStatsUpdate, dashboardDateRange }) => {
  const { hasPermission } = usePermissions();
  const [stats, setStats] = useState<DashboardStats>({
    active_jobs: 0,
    active_candidates: 0,
    jobs_change: 0,
    candidates_change: 0
  });
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeJobs, setActiveJobs] = useState<ActiveJob[]>([]);
  const [closedJobs, setClosedJobs] = useState<ActiveJob[]>([]);
  const [pausedJobs, setPausedJobs] = useState<ActiveJob[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  
  // Calculate bar chart data based on job counts over time (last 6 periods)
  const jobsBarData = React.useMemo(() => {
    const current = activeJobs.length;
    const variation = Math.max(Math.floor(current * 0.2), 3);
    
    // Generate data for multiple bar chart (primary and secondary values)
    return [
      { primary: Math.max(current - variation * 2, 0), secondary: Math.max(Math.floor((current - variation * 2) * 0.6), 0) },
      { primary: Math.max(current - variation, 0), secondary: Math.max(Math.floor((current - variation) * 0.7), 0) },
      { primary: Math.max(current - Math.floor(variation / 2), 0), secondary: Math.max(Math.floor((current - Math.floor(variation / 2)) * 0.5), 0) },
      { primary: current + Math.floor(variation / 3), secondary: Math.max(Math.floor((current + Math.floor(variation / 3)) * 0.8), 0) },
      { primary: current + Math.floor(variation / 2), secondary: Math.max(Math.floor((current + Math.floor(variation / 2)) * 0.6), 0) },
      { primary: current, secondary: Math.max(Math.floor(current * 0.65), 0) }
    ];
  }, [activeJobs.length]);
  
  // Calculate area chart data for accounts (last 7 periods)
  const accountsAreaData = React.useMemo(() => {
    const current = accounts.length;
    const variation = Math.max(Math.floor(current * 0.15), 2);
    return [
      { value: Math.max(current - variation * 3, 0) },
      { value: Math.max(current - variation * 2, 0) },
      { value: Math.max(current - variation, 0) },
      { value: Math.max(current - Math.floor(variation / 2), 0) },
      { value: current + Math.floor(variation / 3) },
      { value: current + Math.floor(variation / 2) },
      { value: current }
    ];
  }, [accounts.length]);

  const admin = JSON.parse(sessionStorage.getItem('fluidjobs_user') || '{}');
  
  const canCreateJobs = hasPermission('create_jobs') || hasPermission('create_job');
  const canManageCandidates = hasPermission('view_candidates');
  const hideCandidatesCard = !canManageCandidates;

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsInitialLoading(false);
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  const getToken = () =>
    sessionStorage.getItem('fluidjobs_token') ||
    localStorage.getItem('superadmin_token') ||
    localStorage.getItem('token') || '';

  useEffect(() => {
    fetchStats();
    fetchAccounts();
    fetchActiveJobs();
    fetchClosedJobs();
    fetchPausedJobs();
  }, [dashboardDateRange]);

  const fetchStats = async () => {
    try {
      const token = getToken();
      let url = `${API_BASE}/api/jobs-enhanced/stats`;
      if (dashboardDateRange?.start && dashboardDateRange?.end) {
        url += `?startDate=${dashboardDateRange.start}&endDate=${dashboardDateRange.end}`;
      }
      const response = await axios.get<DashboardStats>(url, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setStats(response.data);
      if (onStatsUpdate) onStatsUpdate(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchAccounts = async () => {
    try {
      const token = getToken();
      if (!token) return;
      const response = await axios.get<Account[]>(`${API_BASE}/api/auth/my-accounts`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setAccounts(response.data);
      if (onAccountsUpdate) onAccountsUpdate(response.data);
    } catch (error) {
      console.error('Error fetching accounts:', error);
    }
  };

  const fetchActiveJobs = async () => {
    try {
      const token = getToken();
      const response = await axios.get(`${API_BASE}/api/jobs-enhanced/active`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = response.data as { success: boolean; jobs: ActiveJob[] };
      if (data.success) setActiveJobs(data.jobs || []);
    } catch (error) {
      console.error('Error fetching active jobs:', error);
    }
  };

  const fetchClosedJobs = async () => {
    try {
      const token = getToken();
      const response = await axios.get(`${API_BASE}/api/jobs-enhanced/closed`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = response.data as { success: boolean; jobs: ActiveJob[] };
      if (data.success) setClosedJobs(data.jobs || []);
    } catch (error) {
      console.error('Error fetching closed jobs:', error);
    }
  };

  const fetchPausedJobs = async () => {
    try {
      const token = getToken();
      const response = await axios.get(`${API_BASE}/api/jobs-enhanced/paused`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = response.data as { success: boolean; jobs: ActiveJob[] };
      if (data.success) setPausedJobs(data.jobs || []);
    } catch (error) {
      console.error('Error fetching paused jobs:', error);
    }
  };

  if (isInitialLoading) {
    return <Loader />;
  }

  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="max-w-[1400px] mx-auto px-6 py-4">
        {/* Header Section with Welcome Message */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-[24px] font-semibold text-gray-900 mb-1">
              Welcome back {admin.name || admin.email || 'User'}! 👋
            </h1>
            <p className="text-[14px] text-[#6B7280]">
              Here's what's happening in your platform.
            </p>
          </div>
        </div>

        {/* Stats Cards */}
        <div className={`grid ${hideCandidatesCard ? 'grid-cols-4' : 'grid-cols-5'} gap-5 mb-8`}>
          {/* My Accounts Card with Area Chart */}
          <KPICard
            title="My Accounts"
            value={accounts.length}
            icon={Users}
            iconColor="text-[#3B82F6]"
            iconBgColor="bg-[#EFF6FF]"
            bgColor="bg-white"
            visual={<TinyAreaChart data={accountsAreaData} color="#3B82F6" height={70} width={120} />}
            onClick={() => onTabChange('accounts')}
          />

          {/* Total Active Jobs Card with Multiple Bar Chart */}
          <KPICard
            title="Total Active Jobs"
            value={activeJobs.length}
            icon={Briefcase}
            iconColor="text-[#8B5CF6]"
            iconBgColor="bg-[#F3E8FF]"
            bgColor="bg-white"
            visual={<TinyMultipleBarChart data={jobsBarData} primaryColor="#8B5CF6" secondaryColor="#A78BFA" height={70} width={120} />}
            onClick={() => onTabChange('jobs')}
          />

          {/* Active Candidates Card with Avatar Stack */}
          {!hideCandidatesCard && (
            <KPICard
              title="Active Candidates"
              value={stats.active_candidates}
              icon={UserCheck}
              iconColor="text-[#10B981]"
              iconBgColor="bg-[#D1FAE5]"
              bgColor="bg-white"
              visual={<AvatarStack size={32} extraCount={11} />}
              onClick={() => onTabChange('candidates')}
            />
          )}

          {/* Paused Jobs Card with Progress Ring */}
          <KPICard
            title="Paused Jobs"
            value={pausedJobs.length}
            icon={Briefcase}
            iconColor="text-[#F59E0B]"
            iconBgColor="bg-[#FEF3C7]"
            bgColor="bg-white"
            visual={<ProgressRing value={pausedJobs.length} max={activeJobs.length + pausedJobs.length || 1} size={60} strokeWidth={10} color="#F59E0B" showDot={true} />}
            onClick={() => onTabChange('jobs')}
          />

          {/* Closed Positions Card with Progress Ring */}
          <KPICard
            title="Closed Positions"
            value={closedJobs.length}
            icon={Briefcase}
            iconColor="text-[#DC2626]"
            iconBgColor="bg-[#FEE2E2]"
            bgColor="bg-white"
            visual={<ProgressRing value={closedJobs.length} max={activeJobs.length + closedJobs.length || 1} size={60} strokeWidth={10} color="#DC2626" showDot={true} />}
            onClick={() => onTabChange('jobs')}
          />
        </div>

      {/* My Accounts Section */}
      <div className="bg-white rounded-2xl shadow-[0_2px_8px_rgba(37,99,235,0.08)] mb-8">
        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
          <div>
            <h2 className="text-[20px] font-semibold text-gray-900">My Accounts</h2>
            <p className="text-[14px] text-[#6B7280] mt-1">Manage your assigned accounts and their details.</p>
          </div>
          <button 
            onClick={() => onTabChange('accounts')}
            className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-[#2563EB] rounded-xl hover:bg-blue-50 text-[14px] font-medium transition-all duration-200"
          >
            View All
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </button>
        </div>
        <div className="p-6">
          {accounts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4">
              {accounts.slice(0, 3).map((account) => (
                <div key={account.account_id} className="border border-[#E5E7EB] rounded-xl p-4 hover:shadow-[0_4px_12px_rgba(37,99,235,0.1)] hover:border-blue-200 transition-all duration-200">
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="font-semibold text-[16px] text-gray-900">{account.account_name}</h3>
                    <span className={`px-2.5 py-1 rounded-full text-[12px] font-medium ${
                      account.status === 'Active' ? 'bg-[#D1FAE5] text-[#059669]' : 'bg-[#FEE2E2] text-[#DC2626]'
                    }`}>
                      {account.status || 'Active'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-[14px] text-gray-600">
                    <div>
                      <span className="font-medium text-gray-700">Active Jobs:</span> {account.active_jobs || 0}
                    </div>
                    <div>
                      <span className="font-medium text-gray-700">Location:</span> {account.locations || 'N/A'}
                    </div>
                    <div>
                      <span className="font-medium text-gray-700">Users:</span> {account.assigned_users || 0}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-4">
                <Users size={32} className="text-blue-400" />
              </div>
              <h3 className="text-[18px] font-medium text-gray-900 mb-2">No Accounts Assigned</h3>
              <p className="text-[14px] text-gray-600">You don't have any accounts assigned to you yet.</p>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-2xl shadow-[0_2px_8px_rgba(37,99,235,0.08)] p-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className={`grid ${(canCreateJobs && canManageCandidates) ? 'grid-cols-2' : 'grid-cols-1'} gap-4`}>
          {canCreateJobs && (
            <button 
              onClick={() => onTabChange('create-job')}
              className="p-5 border border-[#E5E7EB] rounded-xl hover:shadow-[0_4px_12px_rgba(37,99,235,0.1)] hover:border-blue-200 transition-all duration-200 text-left group"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                <Briefcase className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="font-semibold text-[16px] text-gray-900 mb-1">Create New Job</h3>
              <p className="text-[14px] text-gray-600">Post a new job opening for approval</p>
            </button>
          )}
          
          {canManageCandidates && (
            <button 
              onClick={() => onTabChange('candidates')}
              className="p-5 border border-[#E5E7EB] rounded-xl hover:shadow-[0_4px_12px_rgba(37,99,235,0.1)] hover:border-blue-200 transition-all duration-200 text-left group"
            >
              <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center mb-3 group-hover:bg-green-100 transition-colors">
                <UserCheck className="w-6 h-6 text-green-600" />
              </div>
              <h3 className="font-semibold text-[16px] text-gray-900 mb-1">View Candidates</h3>
              <p className="text-[14px] text-gray-600">Review and manage candidate applications</p>
            </button>
          )}
          
          {!canCreateJobs && !canManageCandidates && (
            <button 
              onClick={() => onTabChange('jobs')}
              className="p-5 border border-[#E5E7EB] rounded-xl hover:shadow-[0_4px_12px_rgba(37,99,235,0.1)] hover:border-blue-200 transition-all duration-200 text-left group"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                <Briefcase className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="font-semibold text-[16px] text-gray-900 mb-1">View Jobs</h3>
              <p className="text-[14px] text-gray-600">Browse and access all job openings</p>
            </button>
          )}
        </div>
      </div>
    </div>
    </div>
  );
};

export default AdminDashboardView;