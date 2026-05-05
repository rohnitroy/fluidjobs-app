import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, X, Search, Users, Calendar, Clock, FileText } from 'lucide-react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface Account {
  id: number;
  name: string;
  status: string;
  locations: string;
  assignedUsers: User[];
  activeJobs: number;
  dateCreated: string;
}

const EditAccount: React.FC = () => {
  const navigate = useNavigate();
  const { accountId } = useParams<{ accountId: string }>();
  
  const [account, setAccount] = useState<Account | null>(null);
  const [accountName, setAccountName] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState('Active');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');

  useEffect(() => {
    fetchAccountData();
    fetchUsers();
  }, [accountId]);

  const fetchAccountData = async () => {
    try {
      const token = localStorage.getItem('superadmin_token');
      const response = await axios.get<Account[]>(`${API_BASE}/api/superadmin/accounts`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const accountData = response.data.find((acc: Account) => acc.id === parseInt(accountId || '0'));
      
      if (accountData) {
        setAccount(accountData);
        setAccountName(accountData.name);
        setLocation(accountData.locations || '');
        setStatus(accountData.status);
        setSelectedUserIds(accountData.assignedUsers?.map((u: User) => u.id) || []);
        setLastUpdated(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching account:', error);
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('superadmin_token');
      const response = await axios.get<User[]>(`${API_BASE}/api/superadmin/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAvailableUsers(response.data);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const token = localStorage.getItem('superadmin_token');
      await axios.put(
        `${API_BASE}/api/superadmin/accounts/${accountId}`,
        {
          name: accountName,
          status: status,
          locations: location,
          assignedUsers: selectedUserIds
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      navigate('/superadmin-dashboard/accounts');
    } catch (error) {
      console.error('Error updating account:', error);
      alert('Failed to update account');
    } finally {
      setSaving(false);
    }
  };

  const toggleUserSelection = (userId: number) => {
    setSelectedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const removeUser = (userId: number) => {
    setSelectedUserIds(prev => prev.filter(id => id !== userId));
  };

  const getSelectedUsers = () => {
    return availableUsers.filter(user => selectedUserIds.includes(user.id));
  };

  const getFilteredUsers = () => {
    return availableUsers.filter(user =>
      user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const getInitials = (name: string) => {
    return name.split(' ').slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-gray-600">Account not found</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9FAFB]">
      {/* Header */}
      <div className="bg-white border-b border-[#E5E7EB]">
        <div className="w-full px-12 py-6">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-[13px] text-[#6B7280] mb-5">
            <span className="cursor-pointer hover:text-gray-900 transition-colors" onClick={() => navigate('/superadmin-dashboard')}>Home</span>
            <span className="text-[#D1D5DB]">/</span>
            <span className="cursor-pointer hover:text-gray-900 transition-colors" onClick={() => navigate('/superadmin-dashboard/accounts')}>Accounts</span>
            <span className="text-[#D1D5DB]">/</span>
            <span className="text-[#111827] font-medium">Edit Account</span>
          </div>

          {/* Header Content */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <button
                onClick={() => navigate('/superadmin-dashboard/accounts')}
                className="flex items-center gap-2 text-[#6B7280] hover:text-[#111827] transition-colors"
              >
                <ArrowLeft size={20} strokeWidth={2} />
                <span className="text-[14px] font-medium">Back to Accounts</span>
              </button>
              <div className="h-8 w-[1px] bg-[#E5E7EB]"></div>
              <div>
                <h1 className="text-[24px] font-semibold text-[#111827] leading-tight">Edit Account</h1>
                <p className="text-[14px] text-[#6B7280] mt-1">Update account details and manage assigned users.</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/superadmin-dashboard/accounts')}
                className="px-5 py-2.5 border border-[#D1D5DB] text-[#374151] rounded-[8px] hover:bg-[#F9FAFB] transition-all text-[14px] font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 bg-[#2563EB] text-white rounded-[8px] hover:bg-[#1D4ED8] transition-all text-[14px] font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                  <polyline points="17 21 17 13 7 13 7 21"/>
                  <polyline points="7 3 7 8 15 8"/>
                </svg>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="w-full px-12 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 max-w-[1600px]">
          {/* Left Column - Form */}
          <div className="space-y-6">
            {/* Basic Information */}
            <div className="bg-white rounded-[12px] p-8 shadow-sm border border-[#E5E7EB]">
              <h2 className="text-[18px] font-semibold text-[#111827] mb-6">Basic Information</h2>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-[14px] font-medium text-[#374151] mb-2">
                    Account Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-4 py-3 border border-[#D1D5DB] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[14px] text-[#111827] placeholder-[#9CA3AF]"
                    placeholder="Enter account name"
                  />
                </div>
                
                <div>
                  <label className="block text-[14px] font-medium text-[#374151] mb-2">
                    Location <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-4 py-3 border border-[#D1D5DB] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[14px] text-[#111827] placeholder-[#9CA3AF]"
                    placeholder="Enter location"
                  />
                </div>
              </div>
            </div>

            {/* Status */}
            <div className="bg-white rounded-[12px] p-8 shadow-sm border border-[#E5E7EB]">
              <h2 className="text-[18px] font-semibold text-[#111827] mb-6">
                Status <span className="text-[#DC2626]">*</span>
              </h2>
              
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setStatus('Active')}
                  className={`px-6 py-3.5 rounded-[8px] text-[14px] font-medium transition-all ${
                    status === 'Active'
                      ? 'bg-[#DCFCE7] text-[#166534] border-2 border-[#22C55E]'
                      : 'bg-[#F9FAFB] text-[#6B7280] border-2 border-[#E5E7EB] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {status === 'Active' && <span className="w-2 h-2 bg-[#22C55E] rounded-full"></span>}
                    Active
                  </div>
                </button>
                
                <button
                  onClick={() => setStatus('Inactive')}
                  className={`px-6 py-3.5 rounded-[8px] text-[14px] font-medium transition-all ${
                    status === 'Inactive'
                      ? 'bg-[#F3F4F6] text-[#374151] border-2 border-[#9CA3AF]'
                      : 'bg-[#F9FAFB] text-[#6B7280] border-2 border-[#E5E7EB] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {status === 'Inactive' && <span className="w-2 h-2 bg-[#6B7280] rounded-full"></span>}
                    Inactive
                  </div>
                </button>
              </div>
            </div>

            {/* Assign Users */}
            <div className="bg-white rounded-[12px] p-8 shadow-sm border border-[#E5E7EB]">
              <h2 className="text-[18px] font-semibold text-[#111827] mb-2">Assign Users</h2>
              <p className="text-[14px] text-[#6B7280] mb-6">Select users who should have access to this account.</p>
              
              {/* Search and Dropdown */}
              <div className="relative mb-6">
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" size={18} strokeWidth={2} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setShowUserDropdown(true)}
                    className="w-full pl-11 pr-4 py-3 border border-[#D1D5DB] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[14px] text-[#111827] placeholder-[#9CA3AF]"
                    placeholder="Search users by name or email..."
                  />
                </div>

                {/* Dropdown */}
                {showUserDropdown && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowUserDropdown(false)} />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-[#E5E7EB] rounded-[8px] shadow-lg z-20 max-h-[320px] overflow-y-auto">
                      {getFilteredUsers().map((user) => (
                        <div
                          key={user.id}
                          onClick={() => toggleUserSelection(user.id)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-[#F9FAFB] cursor-pointer border-b border-[#F3F4F6] last:border-b-0 transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(user.id)}
                            onChange={() => {}}
                            className="w-4 h-4 text-[#2563EB] border-[#D1D5DB] rounded focus:ring-[#2563EB] cursor-pointer"
                          />
                          <div className="w-9 h-9 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] text-[12px] font-semibold">
                            {getInitials(user.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[14px] font-medium text-[#111827] truncate">{user.name}</div>
                            <div className="text-[12px] text-[#6B7280] truncate">{user.email}</div>
                          </div>
                          <div className="text-[12px] text-[#6B7280] bg-[#F3F4F6] px-2.5 py-1 rounded-md font-medium">
                            {user.role}
                          </div>
                        </div>
                      ))}
                      {getFilteredUsers().length === 0 && (
                        <div className="px-4 py-12 text-center text-[14px] text-[#9CA3AF]">
                          No users found
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Selected Users Chips */}
              <div className="flex flex-wrap gap-2">
                {getSelectedUsers().map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center gap-2 px-3 py-2 bg-[#EFF6FF] text-[#2563EB] rounded-full text-[13px] font-medium border border-[#DBEAFE]"
                  >
                    <span className="text-[11px] font-bold">{getInitials(user.name)}</span>
                    <span>{user.name}</span>
                    <button
                      onClick={() => removeUser(user.id)}
                      className="hover:bg-[#DBEAFE] rounded-full p-0.5 transition-colors ml-1"
                    >
                      <X size={14} strokeWidth={2.5} />
                    </button>
                  </div>
                ))}
                {getSelectedUsers().length === 0 && (
                  <div className="text-[14px] text-[#9CA3AF] py-2">No users assigned yet</div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Summary */}
          <div>
            <div className="bg-white rounded-[12px] p-6 shadow-sm border border-[#E5E7EB] sticky top-8">
              <h2 className="text-[18px] font-semibold text-[#111827] mb-6">Account Overview</h2>
              
              {/* Account Avatar and Name */}
              <div className="flex items-center gap-3 mb-6 pb-6 border-b border-[#E5E7EB]">
                <div className="w-14 h-14 rounded-[10px] bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] font-bold text-[18px]">
                  {getInitials(accountName)}
                </div>
                <div>
                  <div className="text-[16px] font-semibold text-[#111827]">{accountName}</div>
                  <div className="text-[13px] text-[#6B7280]">Client Company</div>
                </div>
              </div>

              {/* Summary Items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <div className="w-9 h-9 rounded-[8px] bg-[#F9FAFB] flex items-center justify-center">
                      <FileText size={18} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Status</span>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 ${
                    status === 'Active'
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#F3F4F6] text-[#374151]'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      status === 'Active' ? 'bg-[#22C55E]' : 'bg-[#6B7280]'
                    }`}></span>
                    {status}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <div className="w-9 h-9 rounded-[8px] bg-[#F9FAFB] flex items-center justify-center">
                      <Users size={18} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Assigned Users</span>
                  </div>
                  <span className="text-[14px] font-bold text-[#111827]">{selectedUserIds.length} Users</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <div className="w-9 h-9 rounded-[8px] bg-[#F9FAFB] flex items-center justify-center">
                      <FileText size={18} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Active Jobs</span>
                  </div>
                  <span className="text-[14px] font-bold text-[#111827]">{account.activeJobs || 0} Jobs</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <div className="w-9 h-9 rounded-[8px] bg-[#F9FAFB] flex items-center justify-center">
                      <Calendar size={18} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Date Created</span>
                  </div>
                  <span className="text-[13px] font-semibold text-[#111827]">
                    {new Date(account.dateCreated).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <div className="w-9 h-9 rounded-[8px] bg-[#F9FAFB] flex items-center justify-center">
                      <Clock size={18} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Last Updated</span>
                  </div>
                  <span className="text-[13px] font-semibold text-[#111827]">{lastUpdated}</span>
                </div>
              </div>

              {/* Note */}
              <div className="mt-6 pt-6 border-t border-[#E5E7EB]">
                <div className="flex items-start gap-2.5 text-[12px] text-[#6B7280] bg-[#EFF6FF] p-4 rounded-[8px] border border-[#DBEAFE]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-[#2563EB] flex-shrink-0 mt-0.5">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                    <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <div>
                    <div className="font-semibold text-[#111827] mb-1">Note</div>
                    <div className="leading-relaxed">Changes made here will be reflected across the platform.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditAccount;
