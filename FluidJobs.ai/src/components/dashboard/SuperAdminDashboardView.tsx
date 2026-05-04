import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Search, User as UserIcon, Briefcase, Users, Lock, MoreVertical } from 'lucide-react';
import { useRealtime } from '../../hooks/useRealtime';
import { DateFilterDropdown } from '../DateFilterDropdown';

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
  const [timeFilter, setTimeFilter] = useState('all');

  const admin = JSON.parse(localStorage.getItem('superadmin') || '{}');
  const adminName = admin.name || 'Admin';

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
        {/* Active Accounts Card */}
        <div 
          onClick={() => onTabChange('accounts')}
          className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center">
              <UserIcon className="w-5 h-5 text-[#2563EB]" />
            </div>
          </div>
          <p className="text-[14px] text-[#6B7280] mb-1">Active Accounts</p>
          <p className="text-[28px] font-bold text-gray-900 mb-2">{parseInt(stats.active_accounts as any) || 0}</p>
          <p className="text-[12px] text-[#16A34A] font-medium">
            ↑ 20% vs last 30 days
          </p>
        </div>

        {/* Total Active Jobs Card */}
        <div 
          onClick={() => onTabChange('job-openings')}
          className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] flex items-center justify-center">
              <Briefcase className="w-5 h-5 text-[#7C3AED]" />
            </div>
          </div>
          <p className="text-[14px] text-[#6B7280] mb-1">Total Active Jobs</p>
          <p className="text-[28px] font-bold text-gray-900 mb-2">{parseInt(stats.active_jobs as any) || 0}</p>
          <p className="text-[12px] text-[#16A34A] font-medium">
            ↑ {stats.jobs_change || 30}% vs last 30 days
          </p>
        </div>

        {/* Active Candidates Card */}
        <div 
          onClick={() => onTabChange('candidates')}
          className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#D1FAE5] flex items-center justify-center">
              <Users className="w-5 h-5 text-[#059669]" />
            </div>
          </div>
          <p className="text-[14px] text-[#6B7280] mb-1">Active Candidates</p>
          <p className="text-[28px] font-bold text-gray-900 mb-2">{parseInt(stats.active_candidates as any) || 0}</p>
          <p className="text-[12px] text-[#16A34A] font-medium">
            ↑ {stats.candidates_change || 27}% vs last 30 days
          </p>
        </div>

        {/* Closed Positions Card */}
        <div 
          onClick={() => onTabChange('job-openings')}
          className="bg-white rounded-2xl p-5 shadow-[0_2px_8px_rgba(37,99,235,0.08)] cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(37,99,235,0.15)] hover:border hover:border-blue-100"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#D97706]" />
            </div>
          </div>
          <p className="text-[14px] text-[#6B7280] mb-1">Closed Positions</p>
          <p className="text-[28px] font-bold text-gray-900 mb-2">{parseInt(stats.closed_positions as any) || 0}</p>
          <p className="text-[12px] text-[#9CA3AF] font-medium">
            — 0% vs last 30 days
          </p>
        </div>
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
            className="text-[#2563EB] hover:text-[#1D4ED8] text-[14px] font-medium transition-colors flex items-center gap-1 hover:bg-blue-50 px-3 py-1.5 rounded-lg"
          >
            View All →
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
          <div className="max-h-[400px] overflow-y-auto">
            <table className="w-full border-collapse">
              <thead className="bg-[#F9FAFB] sticky top-0 z-10">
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
    </div>
  );
};

export default SuperAdminDashboardView;
