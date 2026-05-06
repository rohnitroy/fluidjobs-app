import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, MoreVertical, User, Briefcase, Users, Lock } from 'lucide-react';
import { useRealtime } from '../../hooks/useRealtime';
import { DateFilterDropdown } from '../DateFilterDropdown';
import { KPICard, MiniTrendBlocks, MiniBarChart, AvatarStack, ProgressRing, TinyAreaChart, TinyMultipleBarChart } from './KPICard';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface DashboardStats {
  pending_approvals: number;
  total_pending_approvals: number;
  active_accounts: number;
  active_jobs: number;
  active_candidates: number;
  closed_positions: number;
  jobs_change: number;
  candidates_change: number;
}

interface PendingJob {
  id: number;
  title: string;
  company: string;
  created_by_name: string;
}

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

interface SuperAdminDashboardViewProps {
  onTabChange: (tab: string) => void;
  dashboardDateRange?: { start: string; end: string };
  onDateRangeChange?: (start: string, end: string) => void;
}

const SuperAdminDashboardView: React.FC<SuperAdminDashboardViewProps> = ({ onTabChange, dashboardDateRange, onDateRangeChange }) => {
  const [stats, setStats] = useState<DashboardStats>({
    pending_approvals: 0,
    total_pending_approvals: 0,
    active_accounts: 0,
    active_jobs: 0,
    active_candidates: 0,
    closed_positions: 0,
    jobs_change: 0,
    candidates_change: 0
  });
  const [accounts, setAccounts] = useState<any[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const admin = JSON.parse(localStorage.getItem('superadmin') || '{}');
  const adminName = admin.name || 'Admin';
  
  // Calculate bar chart data based on active jobs trend
  const jobsBarData = React.useMemo(() => {
    const current = parseInt(stats.active_jobs as any) || 0;
    const variation = Math.max(Math.floor(current * 0.15), 2);
    
    // Generate data for multiple bar chart (primary and secondary values)
    return [
      { primary: Math.max(current - variation * 2, 0), secondary: Math.max(Math.floor((current - variation * 2) * 0.6), 0) },
      { primary: Math.max(current - variation, 0), secondary: Math.max(Math.floor((current - variation) * 0.7), 0) },
      { primary: Math.max(current - Math.floor(variation / 2), 0), secondary: Math.max(Math.floor((current - Math.floor(variation / 2)) * 0.5), 0) },
      { primary: current + Math.floor(variation / 3), secondary: Math.max(Math.floor((current + Math.floor(variation / 3)) * 0.8), 0) },
      { primary: current + Math.floor(variation / 2), secondary: Math.max(Math.floor((current + Math.floor(variation / 2)) * 0.6), 0) },
      { primary: current, secondary: Math.max(Math.floor(current * 0.65), 0) }
    ];
  }, [stats.active_jobs]);
  
  // Calculate area chart data for accounts (last 7 periods)
  const accountsAreaData = React.useMemo(() => {
    const current = accounts.length || 0;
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

  // Helper function to get user initials
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Helper function to get avatar color
  const getAvatarColor = (name: string) => {
    const colors = [
      'bg-blue-100 text-blue-700',
      'bg-purple-100 text-purple-700',
      'bg-green-100 text-green-700',
      'bg-yellow-100 text-yellow-700',
      'bg-pink-100 text-pink-700',
      'bg-indigo-100 text-indigo-700'
    ];
    const index = name.length % colors.length;
    return colors[index];
  };

  useEffect(() => {
    fetchStats();
    fetchAccounts();
    fetchUsers();
  }, [dashboardDateRange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Real-time updates for SuperAdmin dashboard
  useRealtime({
    job_created:   () => { fetchStats(); fetchAccounts(); },
    job_updated:   () => { fetchStats(); },
    user_created:  () => { fetchUsers(); fetchStats(); },
    user_deleted:  () => { fetchUsers(); fetchStats(); },
    candidate_stage_moved: () => { fetchStats(); },
    interview_scheduled:   () => { fetchStats(); },
  });

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('superadmin_token') || sessionStorage.getItem('fluidjobs_token');
      let url = `${API_BASE}/api/superadmin/stats`;
      if (dashboardDateRange?.start && dashboardDateRange?.end) {
        url += `?startDate=${dashboardDateRange.start}&endDate=${dashboardDateRange.end}`;
      }
      const response = await axios.get<DashboardStats>(url, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchAccounts = async () => {
    try {
      const token = localStorage.getItem('superadmin_token') || sessionStorage.getItem('fluidjobs_token');
      const response = await axios.get<any[]>(`${API_BASE}/api/superadmin/accounts`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setAccounts(response.data);
    } catch (error) {
      console.error('Error fetching accounts:', error);
    }
  };

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('superadmin_token') || sessionStorage.getItem('fluidjobs_token');
      const response = await axios.get<User[]>(`${API_BASE}/api/superadmin/users?search=${searchQuery}`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setUsers(response.data);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };


  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="max-w-[1400px] mx-auto px-6 py-6">
        {/* Header Section */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-[24px] font-semibold text-gray-900 mb-1">
              Welcome back {adminName}! 👋
            </h1>
            <p className="text-[14px] text-[#6B7280]">
              Here's what's happening in your platform.
            </p>
          </div>
          <div className="relative">
            <DateFilterDropdown onDateRangeChange={(start, end) => {
              if (onDateRangeChange) {
                onDateRangeChange(start, end);
              }
            }} />
          </div>
        </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-5 mb-8">
        {/* Active Accounts Card with Area Chart */}
        <KPICard
          title="Active Accounts"
          value={accounts.length || 0}
          icon={User}
          iconColor="text-[#3B82F6]"
          iconBgColor="bg-[#EFF6FF]"
          bgColor="bg-white"
          visual={<TinyAreaChart data={accountsAreaData} color="#3B82F6" height={70} width={120} />}
          onClick={() => onTabChange('accounts')}
        />

        {/* Total Active Jobs Card with Multiple Bar Chart */}
        <KPICard
          title="Total Active Jobs"
          value={parseInt(stats.active_jobs as any) || 0}
          icon={Briefcase}
          iconColor="text-[#8B5CF6]"
          iconBgColor="bg-[#F3E8FF]"
          bgColor="bg-white"
          visual={<TinyMultipleBarChart data={jobsBarData} primaryColor="#8B5CF6" secondaryColor="#A78BFA" height={70} width={120} />}
          onClick={() => onTabChange('job-openings')}
        />

        {/* Active Candidates Card with Avatar Stack */}
        <KPICard
          title="Active Candidates"
          value={parseInt(stats.active_candidates as any) || 0}
          icon={Users}
          iconColor="text-[#10B981]"
          iconBgColor="bg-[#D1FAE5]"
          bgColor="bg-white"
          visual={<AvatarStack size={32} extraCount={11} />}
          onClick={() => onTabChange('candidates')}
        />

        {/* Closed Positions Card with Progress Ring */}
        <KPICard
          title="Closed Positions"
          value={parseInt(stats.closed_positions as any) || 0}
          icon={Lock}
          iconColor="text-[#F59E0B]"
          iconBgColor="bg-[#FEF3C7]"
          bgColor="bg-white"
          visual={<ProgressRing value={0} size={60} strokeWidth={10} color="#F59E0B" showDot={true} />}
          onClick={() => onTabChange('job-openings')}
        />
      </div>

      {/* User Management Section */}
      <div className="bg-white rounded-2xl p-6 shadow-[0_2px_8px_rgba(37,99,235,0.08)]">
        {/* Section Header */}
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-[20px] font-semibold text-gray-900">User Management</h2>
            <p className="text-[14px] text-[#6B7280] mt-1">Manage platform users and their access.</p>
          </div>
          <button 
            onClick={() => onTabChange('users')}
            className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-[#2563EB] rounded-xl hover:bg-blue-50 text-[14px] font-medium transition-all duration-200"
          >
            View All
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </button>
        </div>

        {/* Search Input */}
        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search users by name, email or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 rounded-xl border border-[#E5E7EB] pl-10 pr-4 bg-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent transition-all text-[14px]"
            />
          </div>
        </div>

        {/* User Table */}
        <div className="rounded-xl border border-[#F1F5F9] overflow-hidden">
          <table className="w-full border-collapse">
            <thead className="bg-[#F9FAFB]">
              <tr>
                <th className="text-left py-3 px-4 text-[13px] font-medium text-[#6B7280]">Name</th>
                <th className="text-left py-3 px-4 text-[13px] font-medium text-[#6B7280]">Email</th>
                <th className="text-left py-3 px-4 text-[13px] font-medium text-[#6B7280]">Role</th>
                <th className="text-left py-3 px-4 text-[13px] font-medium text-[#6B7280]">Joined</th>
                <th className="text-left py-3 px-4 text-[13px] font-medium text-[#6B7280]"></th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {users.map((user) => (
                <tr 
                  key={user.id} 
                  className="border-b border-[#F1F5F9] transition-colors duration-200 hover:bg-blue-50"
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-semibold ${getAvatarColor(user.name)}`}>
                        {getInitials(user.name)}
                      </div>
                      <span className="text-[14px] text-gray-900 font-medium">{user.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[14px] text-gray-600">{user.email}</td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium ${
                      user.role?.toLowerCase() === 'superadmin' 
                        ? 'bg-[#EDE9FE] text-[#6D28D9]' 
                        : 'bg-[#DBEAFE] text-[#1D4ED8]'
                    }`}>
                      {user.role || 'Recruiter'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[14px] text-gray-600">
                    {new Date(user.created_at).toLocaleDateString('en-US', { 
                      month: 'short', 
                      day: 'numeric', 
                      year: 'numeric' 
                    })}
                  </td>
                  <td className="py-3 px-4">
                    <button className="p-1.5 hover:bg-blue-50 rounded-md transition-colors">
                      <MoreVertical className="w-4 h-4 text-gray-400" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
};

export default SuperAdminDashboardView;
