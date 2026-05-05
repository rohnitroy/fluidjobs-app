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
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-[1400px] mx-auto px-8 py-6">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
            <span className="cursor-pointer hover:text-gray-900" onClick={() => navigate('/superadmin-dashboard')}>Home</span>
            <span>/</span>
            <span className="cursor-pointer hover:text-gray-900" onClick={() => navigate('/superadmin-dashboard/accounts')}>Accounts</span>
            <span>/</span>
            <span className="text-gray-900 font-medium">Edit Account</span>
          </div>

          {/* Header Content */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/superadmin-dashboard/accounts')}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
              >
                <ArrowLeft size={20} />
                <span className="text-sm font-medium">Back to Accounts</span>
              </button>
              <div className="h-6 w-px bg-gray-300"></div>
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">Edit Account</h1>
                <p className="text-sm text-gray-600 mt-1">Update account details and manage assigned users</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/superadmin-dashboard/accounts')}
                className="px-4 py-2.5 border border-gray-300 text-gray-700 rounded-[10px] hover:bg-gray-50 transition-colors text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2.5 bg-[#2563EB] text-white rounded-[10px] hover:bg-[#1D4ED8] transition-colors text-sm font-medium flex items-center gap-2 disabled:opacity-50"
              >
                <FileText size={16} />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1400px] mx-auto px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Information */}
            <div className="bg-white rounded-[16px] p-6 shadow-sm border border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 mb-6">Basic Information</h2>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Account Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-sm"
                    placeholder="Enter account name"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Location <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-sm"
                    placeholder="Enter location"
                  />
                </div>
              </div>
            </div>

            {/* Status */}
            <div className="bg-white rounded-[16px] p-6 shadow-sm border border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Status <span className="text-red-500">*</span></h2>
              
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setStatus('Active')}
                  className={`px-6 py-3 rounded-[10px] text-sm font-medium transition-all ${
                    status === 'Active'
                      ? 'bg-[#DCFCE7] text-[#166534] border-2 border-[#16A34A]'
                      : 'bg-gray-50 text-gray-600 border-2 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {status === 'Active' && <span className="w-2 h-2 bg-[#16A34A] rounded-full"></span>}
                    Active
                  </div>
                </button>
                
                <button
                  onClick={() => setStatus('Inactive')}
                  className={`px-6 py-3 rounded-[10px] text-sm font-medium transition-all ${
                    status === 'Inactive'
                      ? 'bg-[#F3F4F6] text-[#374151] border-2 border-[#9CA3AF]'
                      : 'bg-gray-50 text-gray-600 border-2 border-gray-200 hover:border-gray-300'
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
            <div className="bg-white rounded-[16px] p-6 shadow-sm border border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">Assign Users</h2>
              <p className="text-sm text-gray-600 mb-4">Select users who should have access to this account.</p>
              
              {/* Search and Dropdown */}
              <div className="relative mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setShowUserDropdown(true)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-sm"
                    placeholder="Search users by name or email..."
                  />
                </div>

                {/* Dropdown */}
                {showUserDropdown && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowUserDropdown(false)} />
                    <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-[10px] shadow-lg z-20 max-h-[300px] overflow-y-auto">
                      {getFilteredUsers().map((user) => (
                        <div
                          key={user.id}
                          onClick={() => toggleUserSelection(user.id)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                        >
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(user.id)}
                            onChange={() => {}}
                            className="w-4 h-4 text-[#2563EB] border-gray-300 rounded focus:ring-[#2563EB]"
                          />
                          <div className="w-8 h-8 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] text-xs font-semibold">
                            {getInitials(user.name)}
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-medium text-gray-900">{user.name}</div>
                            <div className="text-xs text-gray-500">{user.email}</div>
                          </div>
                          <div className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                            {user.role}
                          </div>
                        </div>
                      ))}
                      {getFilteredUsers().length === 0 && (
                        <div className="px-4 py-8 text-center text-sm text-gray-500">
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
                    className="flex items-center gap-2 px-3 py-1.5 bg-[#EFF6FF] text-[#2563EB] rounded-full text-sm font-medium"
                  >
                    <span className="text-xs font-semibold">{getInitials(user.name)}</span>
                    <span>{user.name}</span>
                    <button
                      onClick={() => removeUser(user.id)}
                      className="hover:bg-[#DBEAFE] rounded-full p-0.5 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {getSelectedUsers().length === 0 && (
                  <div className="text-sm text-gray-500 py-2">No users assigned yet</div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Summary */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-[16px] p-6 shadow-sm border border-gray-200 sticky top-8">
              <h2 className="text-lg font-semibold text-gray-900 mb-6">Account Overview</h2>
              
              {/* Account Avatar and Name */}
              <div className="flex items-center gap-3 mb-6 pb-6 border-b border-gray-200">
                <div className="w-12 h-12 rounded-[10px] bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] font-semibold text-lg">
                  {getInitials(accountName)}
                </div>
                <div>
                  <div className="text-base font-semibold text-gray-900">{accountName}</div>
                  <div className="text-sm text-gray-500">Client Company</div>
                </div>
              </div>

              {/* Summary Items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                      <FileText size={16} className="text-gray-600" />
                    </div>
                    <span>Status</span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                    status === 'Active'
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#F3F4F6] text-[#374151]'
                  }`}>
                    <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 ${
                      status === 'Active' ? 'bg-[#16A34A]' : 'bg-[#6B7280]'
                    }`}></span>
                    {status}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                      <Users size={16} className="text-gray-600" />
                    </div>
                    <span>Assigned Users</span>
                  </div>
                  <span className="text-sm font-semibold text-gray-900">{selectedUserIds.length} Users</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                      <FileText size={16} className="text-gray-600" />
                    </div>
                    <span>Active Jobs</span>
                  </div>
                  <span className="text-sm font-semibold text-gray-900">{account.activeJobs || 0} Jobs</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                      <Calendar size={16} className="text-gray-600" />
                    </div>
                    <span>Date Created</span>
                  </div>
                  <span className="text-sm font-medium text-gray-900">
                    {new Date(account.dateCreated).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                      <Clock size={16} className="text-gray-600" />
                    </div>
                    <span>Last Updated</span>
                  </div>
                  <span className="text-sm font-medium text-gray-900">{lastUpdated}</span>
                </div>
              </div>

              {/* Note */}
              <div className="mt-6 pt-6 border-t border-gray-200">
                <div className="flex items-start gap-2 text-xs text-gray-600 bg-blue-50 p-3 rounded-lg">
                  <FileText size={14} className="text-[#2563EB] flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-gray-900 mb-1">Note</div>
                    <div>Changes made here will be reflected across the platform.</div>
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
