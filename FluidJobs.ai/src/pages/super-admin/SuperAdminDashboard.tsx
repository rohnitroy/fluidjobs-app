import React, { useState, useEffect } from 'react';
import { useNavigate, Outlet } from 'react-router-dom';
import axios from 'axios';
import SuperAdminSidebar from '../../components/super-admin/SuperAdminSidebar';
import SuperAdminBreadcrumbs from '../../components/super-admin/SuperAdminBreadcrumbs';
import AIMentorChatbot from '../../components/super-admin/AIMentorChatbot';
import Loader from '../../components/Loader';
import { useCurrentUser } from '../../hooks/useCurrentUser';

const SuperAdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const adminStored = JSON.parse(localStorage.getItem('superadmin') || '{}');
  const { user: adminLive, profilePicture } = useCurrentUser();
  const admin = adminLive || adminStored;
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    pendingApprovals: 0,
    activeAccounts: 0,
    activeJobs: 0
  });

  useEffect(() => {
    // Guard: redirect to login if no superadmin session
    const token = localStorage.getItem('superadmin_token');
    const user = localStorage.getItem('superadmin');
    if (!token || !user) {
      navigate('/login', { replace: true });
      return;
    }

    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        // Fetch stats and accounts count
        const token = localStorage.getItem('superadmin_token') || sessionStorage.getItem('fluidjobs_token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        
        const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';
        const [statsRes, accountsRes] = await Promise.all([
          axios.get(`${API_BASE}/api/superadmin/stats`, { headers }),
          axios.get(`${API_BASE}/api/superadmin/accounts`, { headers })
        ]);

        setStats({
          pendingApprovals: (statsRes.data as any).pending_approvals || 0,
          activeJobs: (statsRes.data as any).active_jobs || 0,
          activeAccounts: (accountsRes.data as any[]).length || 0
        });
      } catch (error) {
        console.error('Error fetching dashboard stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('superadmin_token');
    localStorage.removeItem('superadmin');
    navigate('/login');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <Loader themeState="light" />
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <SuperAdminSidebar
        isExpanded={isSidebarExpanded}
        setIsExpanded={setIsSidebarExpanded}
        adminName={admin.name}
        adminEmail={admin.email}
        adminProfilePicture={profilePicture || admin.profile_picture}
        stats={stats}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 transition-all duration-300 ${isSidebarExpanded ? 'ml-[280px]' : 'ml-20'
          } flex flex-col h-screen overflow-hidden`}
      >
        {/* Fixed Breadcrumb */}
        <div className="flex-shrink-0 px-6 pt-6 pb-2 bg-gray-50">
          <SuperAdminBreadcrumbs />
        </div>
        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto">
          <Outlet />
        </div>
      </div>

      {/* Floating AI Mentor Chatbot */}
      <AIMentorChatbot />
    </div>
  );
};

export default SuperAdminDashboard;
