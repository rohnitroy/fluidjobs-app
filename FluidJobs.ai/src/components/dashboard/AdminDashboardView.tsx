import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Users, Briefcase, UserCheck } from 'lucide-react';
import Loader from '../Loader';
import { usePermissions } from '../../contexts/PermissionsContext';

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

  const admin = JSON.parse(sessionStorage.getItem('fluidjobs_user') || '{}');
  
  const canCreateJobs = hasPermission('create_job');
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
      <div className="max-w-[1400px] mx-auto px-6 py-6">
        {/* Stats Cards */}
        <div className={`grid ${hideCandidatesCard ? 'grid-cols-4' : 'grid-cols-5'} gap-5 mb-8`}>
          <div 
            onClick={() => onTabChange('accounts')}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center">
                <Users className="w-5 h-5 text-[#2563EB]" />
              </div>
            </div>
            <p className="text-[14px] text-[#6B7280] mb-1">My Accounts</p>
            <p className="text-[28px] font-bold text-gray-900">{accounts.length}</p>
          </div>

          <div 
            onClick={() => onTabChange('jobs')}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] flex items-center justify-center">
                <Briefcase className="w-5 h-5 text-[#7C3AED]" />
              </div>
            </div>
            <p className="text-[14px] text-[#6B7280] mb-1">Total Active Jobs</p>
            <p className="text-[28px] font-bold text-gray-900">{activeJobs.length}</p>
          </div>

          {!hideCandidatesCard && (
            <div 
              onClick={() => onTabChange('candidates')}
              className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-[#D1FAE5] flex items-center justify-center">
                  <UserCheck className="w-5 h-5 text-[#059669]" />
                </div>
              </div>
              <p className="text-[14px] text-[#6B7280] mb-1">Active Candidates</p>
              <p className="text-[28px] font-bold text-gray-900 mb-2">{stats.active_candidates}</p>
              {stats.candidates_change !== 0 && (
                <p className={`text-[12px] font-medium ${stats.candidates_change > 0 ? 'text-[#16A34A]' : 'text-red-600'}`}>
                  {stats.candidates_change > 0 ? '↑' : '↓'} {stats.candidates_change > 0 ? '+' : ''}{stats.candidates_change}% vs last 30 days
                </p>
              )}
            </div>
          )}

          <div 
            onClick={() => onTabChange('jobs')}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center">
                <Briefcase className="w-5 h-5 text-[#D97706]" />
              </div>
            </div>
            <p className="text-[14px] text-[#6B7280] mb-1">Paused Jobs</p>
            <p className="text-[28px] font-bold text-yellow-600">{pausedJobs.length}</p>
          </div>

          <div 
            onClick={() => onTabChange('jobs')}
            className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEE2E2] flex items-center justify-center">
                <Briefcase className="w-5 h-5 text-[#DC2626]" />
              </div>
            </div>
            <p className="text-[14px] text-[#6B7280] mb-1">Closed Positions</p>
            <p className="text-[28px] font-bold text-gray-900">{closedJobs.length}</p>
          </div>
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
            className="text-[#2563EB] hover:text-[#1D4ED8] text-[14px] font-medium transition-colors flex items-center gap-1 hover:bg-blue-50 px-3 py-1.5 rounded-lg"
          >
            View All →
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