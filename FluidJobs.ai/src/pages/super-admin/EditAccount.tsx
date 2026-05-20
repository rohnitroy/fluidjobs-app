import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { X, Search, Users, Calendar, Clock, FileText } from 'lucide-react';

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
  const [locationSearch, setLocationSearch] = useState('');
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const [locationOptions, setLocationOptions] = useState<string[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [status, setStatus] = useState('Active');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [availableUsers, setAvailableUsers] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');

  useEffect(() => {
    fetchAccountData();
    fetchUsers();
  }, [accountId]);

  // Debounced location search using the suggestions API
  useEffect(() => {
    if (!locationSearch || locationSearch.length < 2) {
      setLocationOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoadingLocations(true);
      try {
        const res = await axios.get<string[]>(`${API_BASE}/api/suggestions/locations`, {
          params: { q: locationSearch }
        });
        setLocationOptions(res.data || []);
      } catch {
        setLocationOptions([]);
      } finally {
        setLoadingLocations(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [locationSearch]);

  const getToken = () => 
    sessionStorage.getItem('fluidjobs_token') || 
    localStorage.getItem('superadmin_token') || 
    localStorage.getItem('token') || '';

  const fetchAccountData = async () => {
    try {
      const token = getToken();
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
      const token = getToken();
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
      const token = getToken();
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
      // Navigate back based on context
      if (window.location.pathname.includes('/admin-dashboard')) {
        navigate(-1);
      } else {
        navigate('/superadmin/accounts');
      }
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
        <div className="w-full px-8 py-4">
          {/* Header Content - Title and Buttons Only */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-[22px] font-semibold text-[#111827] leading-tight">Edit Account</h1>
              <p className="text-[13px] text-[#6B7280] mt-0.5">Update account details and manage assigned users.</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/superadmin/accounts')}
                className="px-4 py-2 border border-[#D1D5DB] text-[#374151] rounded-[8px] hover:bg-[#F9FAFB] transition-all text-[13px] font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-[#2563EB] text-white rounded-[8px] hover:bg-[#1D4ED8] transition-all text-[13px] font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
      <div className="w-full px-8 py-5">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 max-w-[1600px]">
          {/* Left Column - Form */}
          <div className="space-y-5">
            {/* Basic Information */}
            <div className="bg-white rounded-[10px] p-5 border border-[#E5E7EB]">
              <h2 className="text-[16px] font-semibold text-[#111827] mb-4">Basic Information</h2>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Account Name <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D1D5DB] rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[13px] text-[#111827] placeholder-[#9CA3AF]"
                    placeholder="Enter account name"
                  />
                </div>
                
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1.5">
                    Location <span className="text-[#DC2626]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={location || locationSearch}
                      onChange={(e) => {
                        setLocationSearch(e.target.value);
                        setLocation('');
                        setShowLocationDropdown(e.target.value.length >= 2);
                      }}
                      onFocus={() => {
                        if (!location && locationSearch.length >= 2) setShowLocationDropdown(true);
                      }}
                      onBlur={() => setTimeout(() => setShowLocationDropdown(false), 200)}
                      className="w-full px-3 py-2 border border-[#D1D5DB] rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[13px] text-[#111827] placeholder-[#9CA3AF]"
                      placeholder="Search location..."
                    />
                    {location && (
                      <button
                        type="button"
                        onClick={() => { setLocation(''); setLocationSearch(''); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
                      >
                        ×
                      </button>
                    )}
                    {showLocationDropdown && !location && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                        {loadingLocations ? (
                          <div className="px-3 py-2.5 text-[13px] text-gray-400 text-center">Searching...</div>
                        ) : locationOptions.length === 0 && locationSearch.length >= 2 ? (
                          <div className="px-3 py-2.5 text-[13px] text-gray-400 text-center">No locations found</div>
                        ) : (
                          locationOptions.map((loc) => (
                            <div
                              key={loc}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setLocation(loc);
                                setLocationSearch('');
                                setShowLocationDropdown(false);
                              }}
                              className="px-3 py-2 hover:bg-blue-50 cursor-pointer text-[13px] text-gray-700 transition-colors"
                            >
                              {loc}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Status */}
            <div className="bg-white rounded-[10px] p-5 border border-[#E5E7EB]">
              <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
                Status <span className="text-[#DC2626]">*</span>
              </h2>
              
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setStatus('Active')}
                  className={`px-4 py-2.5 rounded-[6px] text-[13px] font-medium transition-all ${
                    status === 'Active'
                      ? 'bg-[#DCFCE7] text-[#166534] border-2 border-[#22C55E]'
                      : 'bg-[#F9FAFB] text-[#6B7280] border-2 border-[#E5E7EB] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {status === 'Active' && <span className="w-1.5 h-1.5 bg-[#22C55E] rounded-full"></span>}
                    Active
                  </div>
                </button>
                
                <button
                  onClick={() => setStatus('Inactive')}
                  className={`px-4 py-2.5 rounded-[6px] text-[13px] font-medium transition-all ${
                    status === 'Inactive'
                      ? 'bg-[#F3F4F6] text-[#374151] border-2 border-[#9CA3AF]'
                      : 'bg-[#F9FAFB] text-[#6B7280] border-2 border-[#E5E7EB] hover:border-[#D1D5DB]'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {status === 'Inactive' && <span className="w-1.5 h-1.5 bg-[#6B7280] rounded-full"></span>}
                    Inactive
                  </div>
                </button>
              </div>
            </div>

            {/* Assign Users */}
            <div className="bg-white rounded-[10px] p-5 border border-[#E5E7EB]">
              <h2 className="text-[16px] font-semibold text-[#111827] mb-1">Assign Users</h2>
              <p className="text-[13px] text-[#6B7280] mb-4">Select users who should have access to this account.</p>
              
              {/* Search Input */}
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" size={16} strokeWidth={2} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-9 py-2 border border-[#D1D5DB] rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent text-[13px] text-[#111827] placeholder-[#9CA3AF]"
                  placeholder="Search users by name or email..."
                />
                {/* Dropdown Arrow Icon */}
                <svg 
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none" 
                  width="14" 
                  height="14" 
                  viewBox="0 0 24 24" 
                  fill="none" 
                  stroke="currentColor" 
                  strokeWidth="2"
                >
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </div>

              {/* Selected Users Chips - Show above the list */}
              {getSelectedUsers().length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {getSelectedUsers().map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center gap-1.5 px-2.5 py-1 bg-[#E0EDFF] text-[#2563EB] rounded-[6px] text-[12px] font-medium"
                    >
                      <div className="w-5 h-5 rounded bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] flex items-center justify-center text-white text-[9px] font-bold flex-shrink-0">
                        {getInitials(user.name)}
                      </div>
                      <span>{user.name}</span>
                      <button
                        onClick={() => removeUser(user.id)}
                        className="hover:bg-[#DBEAFE] rounded p-0.5 transition-colors"
                      >
                        <X size={12} strokeWidth={2.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Users List - Always visible, not a dropdown */}
              <div className="border border-[#E5E7EB] rounded-[6px] max-h-[240px] overflow-y-auto">
                {getFilteredUsers().map((user, index) => (
                  <div
                    key={user.id}
                    onClick={() => toggleUserSelection(user.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 hover:bg-[#F9FAFB] cursor-pointer transition-colors ${
                      index !== getFilteredUsers().length - 1 ? 'border-b border-[#F3F4F6]' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedUserIds.includes(user.id)}
                      onChange={() => {}}
                      className="w-3.5 h-3.5 text-[#2563EB] border-[#D1D5DB] rounded focus:ring-[#2563EB] cursor-pointer"
                    />
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0">
                      {getInitials(user.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium text-[#111827] truncate">{user.name}</div>
                      <div className="text-[11px] text-[#6B7280] truncate">{user.email}</div>
                    </div>
                    <div className="text-[11px] text-[#6B7280] bg-[#F3F4F6] px-2 py-0.5 rounded font-medium flex-shrink-0">
                      {user.role}
                    </div>
                  </div>
                ))}
                {getFilteredUsers().length === 0 && (
                  <div className="px-3 py-8 text-center text-[13px] text-[#9CA3AF]">
                    No users found
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column - Summary */}
          <div>
            <div className="bg-white rounded-[10px] p-5 border border-[#E5E7EB] sticky top-6">
              <h2 className="text-[16px] font-semibold text-[#111827] mb-4">Account Overview</h2>
              
              {/* Account Avatar and Name */}
              <div className="flex items-center gap-2.5 mb-4 pb-4 border-b border-[#E5E7EB]">
                <div className="w-12 h-12 rounded-[8px] bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] flex items-center justify-center text-white font-bold text-[16px]">
                  {getInitials(accountName)}
                </div>
                <div>
                  <div className="text-[15px] font-semibold text-[#111827]">{accountName}</div>
                  <div className="text-[12px] text-[#6B7280]">Client Company</div>
                </div>
              </div>

              {/* Summary Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#6B7280]">
                    <div className="w-8 h-8 rounded-[6px] bg-[#F9FAFB] flex items-center justify-center">
                      <FileText size={16} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Status</span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 ${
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

                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#6B7280]">
                    <div className="w-8 h-8 rounded-[6px] bg-[#F9FAFB] flex items-center justify-center">
                      <Users size={16} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Assigned Users</span>
                  </div>
                  <span className="text-[13px] font-bold text-[#111827]">{selectedUserIds.length} Users</span>
                </div>

                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#6B7280]">
                    <div className="w-8 h-8 rounded-[6px] bg-[#F9FAFB] flex items-center justify-center">
                      <FileText size={16} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Active Jobs</span>
                  </div>
                  <span className="text-[13px] font-bold text-[#111827]">{account.activeJobs || 0} Jobs</span>
                </div>

                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#6B7280]">
                    <div className="w-8 h-8 rounded-[6px] bg-[#F9FAFB] flex items-center justify-center">
                      <Calendar size={16} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Date Created</span>
                  </div>
                  <span className="text-[12px] font-semibold text-[#111827]">
                    {new Date(account.dateCreated).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2.5 text-[13px] text-[#6B7280]">
                    <div className="w-8 h-8 rounded-[6px] bg-[#F9FAFB] flex items-center justify-center">
                      <Clock size={16} className="text-[#6B7280]" strokeWidth={2} />
                    </div>
                    <span className="font-medium">Last Updated</span>
                  </div>
                  <span className="text-[12px] font-semibold text-[#111827]">{lastUpdated}</span>
                </div>
              </div>

              {/* Note */}
              <div className="mt-4 pt-4 border-t border-[#E5E7EB]">
                <div className="flex items-start gap-2 text-[11px] text-[#6B7280] bg-[#EFF6FF] p-3 rounded-[6px] border border-[#DBEAFE]">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-[#2563EB] flex-shrink-0 mt-0.5">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                    <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <div>
                    <div className="font-semibold text-[#111827] mb-0.5">Note</div>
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
