import React, { useState } from 'react';
import { Building2, MapPin, Users as UsersIcon, X, Search, Check } from 'lucide-react';

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface CreateAccountRedesignedProps {
  newAccount: {
    name: string;
    status: string;
    locations: string[];
    assignedUsers: number[];
  };
  setNewAccount: React.Dispatch<React.SetStateAction<{
    name: string;
    status: string;
    locations: string[];
    assignedUsers: number[];
  }>>;
  users: User[];
  locationOptions: string[];
  onCancel: () => void;
  onSubmit: () => Promise<void>;
  creatingAccount: boolean;
}

const CreateAccountRedesigned: React.FC<CreateAccountRedesignedProps> = ({
  newAccount,
  setNewAccount,
  users,
  locationOptions,
  onCancel,
  onSubmit,
  creatingAccount
}) => {
  const [locationSearch, setLocationSearch] = useState('');
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');

  const selectedUsers = users.filter(u => newAccount.assignedUsers.includes(u.id));
  const filteredUsers = users.filter(u => 
    u.name.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
    u.role.toLowerCase().includes(userSearchQuery.toLowerCase())
  );

  const getRoleBadgeClass = (role: string) => {
    const roleUpper = role.toUpperCase();
    if (roleUpper === 'RECRUITER') return 'bg-[#DCFCE7] text-[#15803D] border-[#22C55E]';
    if (roleUpper === 'SUPERADMIN') return 'bg-[#EDE9FE] text-[#7C3AED] border-[#A78BFA]';
    if (roleUpper === 'ADMIN') return 'bg-[#DBEAFE] text-[#2563EB] border-[#60A5FA]';
    if (roleUpper === 'HR') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]';
    return 'bg-gray-100 text-gray-700 border-gray-300';
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <div className="w-full h-full bg-[#F8FAFC] overflow-auto">
      <div className="max-w-[1400px] mx-auto p-8">
        {/* Header Section */}
        <div className="flex justify-between items-start mb-7">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#EEF4FF] flex items-center justify-center flex-shrink-0">
              <Building2 size={28} className="text-[#2563EB]" />
            </div>
            <div>
              <h1 className="text-[40px] font-bold text-[#0F172A] leading-tight">Create New Account</h1>
              <p className="text-[16px] text-[#64748B] mt-1.5">Add a new client account to the system</p>
            </div>
          </div>
        </div>

        {/* Main Content - Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[65%_35%] gap-6">
          {/* Left Column - Form */}
          <div className="space-y-6">
            {/* Account Information Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-7 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
              {/* Card Header */}
              <div className="flex items-start gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-[#F8FAFC] flex items-center justify-center flex-shrink-0">
                  <Building2 size={20} className="text-[#2563EB]" />
                </div>
                <div>
                  <h2 className="text-[24px] font-bold text-[#0F172A]">Account Information</h2>
                  <p className="text-[14px] text-[#64748B] mt-0.5">Fill in the details to create a new account</p>
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-5">
                {/* Account Name - Full Width */}
                <div>
                  <label className="block text-[14px] font-semibold text-[#0F172A] mb-2">
                    Account Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newAccount.name}
                    onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                    className="w-full h-[52px] px-4 rounded-[14px] border border-[#CBD5E1] bg-white text-[15px] text-[#0F172A] placeholder-[#94A3B8] transition-all duration-200 focus:outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_4px_rgba(37,99,235,0.12)]"
                    placeholder="Enter account name"
                  />
                </div>

                {/* Status and Location - Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Status */}
                  <div>
                    <label className="block text-[14px] font-semibold text-[#0F172A] mb-2">
                      Status <span className="text-red-500">*</span>
                    </label>
                    <div className="flex gap-3">
                      {['Active', 'Inactive'].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setNewAccount({ ...newAccount, status: s })}
                          className={`flex-1 h-[52px] rounded-[14px] font-semibold text-[15px] transition-all duration-200 ${
                            newAccount.status === s
                              ? s === 'Active'
                                ? 'bg-[#DCFCE7] border-2 border-[#22C55E] text-[#15803D]'
                                : 'bg-[#FEE2E2] border-2 border-[#EF4444] text-[#991B1B]'
                              : 'bg-white border border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Location */}
                  <div>
                    <label className="block text-[14px] font-semibold text-[#0F172A] mb-2">
                      Location
                    </label>
                    <div className="relative">
                      <MapPin size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="text"
                        value={newAccount.locations.length > 0 ? newAccount.locations[0] : locationSearch}
                        onChange={(e) => {
                          setLocationSearch(e.target.value);
                          setNewAccount({ ...newAccount, locations: [] });
                          setShowLocationDropdown(e.target.value.length > 0);
                        }}
                        onFocus={() => {
                          if (newAccount.locations.length === 0) setShowLocationDropdown(locationSearch.length > 0);
                        }}
                        onBlur={() => setTimeout(() => setShowLocationDropdown(false), 300)}
                        className="w-full h-[52px] pl-11 pr-4 rounded-[14px] border border-[#CBD5E1] bg-white text-[15px] text-[#0F172A] placeholder-[#94A3B8] transition-all duration-200 focus:outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_4px_rgba(37,99,235,0.12)]"
                        placeholder="Search location..."
                      />
                      {showLocationDropdown && locationSearch && (
                        <div className="absolute z-50 w-full mt-2 bg-white border border-[#E2E8F0] rounded-[14px] shadow-[0_8px_24px_rgba(15,23,42,0.12)] max-h-60 overflow-y-auto">
                          {locationOptions
                            .filter(loc => loc.toLowerCase().includes(locationSearch.toLowerCase()))
                            .map((location) => (
                              <div
                                key={location}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setNewAccount({ ...newAccount, locations: [location] });
                                  setLocationSearch('');
                                  setShowLocationDropdown(false);
                                }}
                                className="px-4 py-3 hover:bg-[#F8FAFC] cursor-pointer text-[14px] text-[#0F172A] transition-colors"
                              >
                                {location}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Team Assignment Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-7 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
              {/* Card Header */}
              <div className="flex items-start gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-[#F8FAFC] flex items-center justify-center flex-shrink-0">
                  <UsersIcon size={20} className="text-[#2563EB]" />
                </div>
                <div>
                  <h2 className="text-[24px] font-bold text-[#0F172A]">Team Assignment</h2>
                  <p className="text-[14px] text-[#64748B] mt-0.5">Select users who will have access to this account</p>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative mb-4">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  className="w-full h-[48px] pl-11 pr-4 rounded-[14px] bg-[#F8FAFC] border border-[#E2E8F0] text-[14px] text-[#0F172A] placeholder-[#94A3B8] transition-all duration-200 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:shadow-[0_0_0_4px_rgba(37,99,235,0.12)]"
                  placeholder="Search users by name, email or role..."
                />
              </div>

              {/* Selected Users Chips */}
              {selectedUsers.length > 0 && (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[13px] font-semibold text-[#64748B] uppercase tracking-wide">
                      Selected ({selectedUsers.length})
                    </p>
                    <button
                      onClick={() => setNewAccount({ ...newAccount, assignedUsers: [] })}
                      className="text-[13px] text-[#2563EB] hover:text-[#1D4ED8] font-medium"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedUsers.map((user) => (
                      <div
                        key={user.id}
                        className="h-[42px] px-3.5 rounded-[12px] bg-white border border-[#DCE7FF] flex items-center gap-2.5 transition-all hover:shadow-sm"
                      >
                        <div className="w-7 h-7 rounded-full bg-[#EEF4FF] flex items-center justify-center text-[11px] font-bold text-[#2563EB]">
                          {getInitials(user.name)}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[13px] font-semibold text-[#0F172A] leading-tight">{user.name}</span>
                          <span className="text-[11px] text-[#64748B] leading-tight">{user.role}</span>
                        </div>
                        <button
                          onClick={() => {
                            setNewAccount(prev => ({
                              ...prev,
                              assignedUsers: prev.assignedUsers.filter(id => id !== user.id)
                            }));
                          }}
                          className="ml-1 w-5 h-5 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center transition-colors"
                        >
                          <X size={14} className="text-[#64748B]" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* User List */}
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                <p className="text-[13px] font-semibold text-[#64748B] uppercase tracking-wide mb-3">
                  All Users
                </p>
                {filteredUsers.map((user) => {
                  const isSelected = newAccount.assignedUsers.includes(user.id);
                  return (
                    <div
                      key={user.id}
                      onClick={() => {
                        setNewAccount(prev => ({
                          ...prev,
                          assignedUsers: isSelected
                            ? prev.assignedUsers.filter(id => id !== user.id)
                            : [...prev.assignedUsers, user.id]
                        }));
                      }}
                      className={`h-[72px] px-4 rounded-[14px] border transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'border-[#2563EB] bg-[#F8FBFF]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-center h-full gap-3.5">
                        {/* Checkbox */}
                        <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                          isSelected ? 'bg-[#2563EB] border-[#2563EB]' : 'border-[#CBD5E1] bg-white'
                        }`}>
                          {isSelected && <Check size={14} className="text-white" strokeWidth={3} />}
                        </div>

                        {/* Avatar */}
                        <div className="w-11 h-11 rounded-full bg-[#EEF4FF] flex items-center justify-center text-[14px] font-bold text-[#2563EB] flex-shrink-0">
                          {getInitials(user.name)}
                        </div>

                        {/* User Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-[15px] font-semibold text-[#0F172A] truncate">{user.name}</p>
                          <p className="text-[13px] text-[#64748B] truncate">{user.email}</p>
                        </div>

                        {/* Role Badge */}
                        <div className={`px-3 py-1.5 rounded-[8px] border text-[12px] font-semibold ${getRoleBadgeClass(user.role)}`}>
                          {user.role}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex justify-end gap-4 pt-2">
              <button
                onClick={onCancel}
                className="h-[52px] px-7 rounded-[14px] bg-white border border-[#CBD5E1] text-[#475569] font-semibold text-[15px] hover:bg-[#F8FAFC] hover:border-[#94A3B8] transition-all duration-200"
              >
                Cancel
              </button>
              <button
                onClick={onSubmit}
                disabled={creatingAccount || !newAccount.name}
                className="h-[52px] px-8 rounded-[14px] bg-[#2563EB] text-white font-semibold text-[15px] shadow-[0_10px_24px_rgba(37,99,235,0.24)] hover:bg-[#1D4ED8] hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
              >
                {creatingAccount ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </div>

          {/* Right Column - Preview */}
          <div className="space-y-6 lg:sticky lg:top-6 h-fit">
            {/* Account Preview Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-7 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
              <h3 className="text-[18px] font-bold text-[#0F172A] mb-1">Account Preview</h3>
              <p className="text-[13px] text-[#64748B] mb-6">This is how your account will look</p>

              {/* Preview Header with Gradient */}
              <div className="h-[120px] rounded-[20px] bg-gradient-to-br from-[#EEF4FF] to-white mb-6 relative overflow-hidden">
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-24 h-24 rounded-full bg-white border-[6px] border-[#F8FAFC] shadow-[0_8px_24px_rgba(15,23,42,0.08)] flex items-center justify-center">
                    <Building2 size={40} className="text-[#2563EB]" />
                  </div>
                </div>
              </div>

              {/* Account Name */}
              <div className="text-center mb-6">
                <h4 className="text-[22px] font-bold text-[#0F172A] mb-2">
                  {newAccount.name || 'Demo Company Pvt. Ltd.'}
                </h4>
                <div className={`inline-flex px-3 py-1.5 rounded-full text-[12px] font-semibold ${
                  newAccount.status === 'Active'
                    ? 'bg-[#DCFCE7] text-[#15803D] border border-[#22C55E]'
                    : 'bg-[#FEE2E2] text-[#991B1B] border border-[#EF4444]'
                }`}>
                  {newAccount.status}
                </div>
              </div>

              {/* Preview Metadata */}
              <div className="space-y-3 mb-6">
                <div className="flex items-center gap-3 text-[14px]">
                  <MapPin size={16} className="text-[#64748B] flex-shrink-0" />
                  <span className="text-[#64748B] font-medium">Location</span>
                  <span className="ml-auto text-[#0F172A] font-semibold">
                    {newAccount.locations.length > 0 ? newAccount.locations[0] : 'Pune, Maharashtra'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[14px]">
                  <Building2 size={16} className="text-[#64748B] flex-shrink-0" />
                  <span className="text-[#64748B] font-medium">Status</span>
                  <span className="ml-auto text-[#0F172A] font-semibold">{newAccount.status}</span>
                </div>
                <div className="flex items-center gap-3 text-[14px]">
                  <UsersIcon size={16} className="text-[#64748B] flex-shrink-0" />
                  <span className="text-[#64748B] font-medium">Assigned Users</span>
                  <span className="ml-auto text-[#0F172A] font-semibold">{newAccount.assignedUsers.length} Users</span>
                </div>
              </div>

              {/* Assigned Team Preview */}
              {selectedUsers.length > 0 && (
                <div>
                  <p className="text-[13px] font-semibold text-[#64748B] uppercase tracking-wide mb-3">
                    Assigned Team ({selectedUsers.length})
                  </p>
                  <div className="space-y-2">
                    {selectedUsers.slice(0, 3).map((user) => (
                      <div key={user.id} className="flex items-center gap-3 p-2.5 rounded-[10px] bg-[#F8FAFC]">
                        <div className="w-9 h-9 rounded-full bg-[#EEF4FF] flex items-center justify-center text-[12px] font-bold text-[#2563EB]">
                          {getInitials(user.name)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-semibold text-[#0F172A] truncate">{user.name}</p>
                          <p className="text-[11px] text-[#64748B] truncate">{user.role}</p>
                        </div>
                      </div>
                    ))}
                    {selectedUsers.length > 3 && (
                      <div className="text-center py-2 text-[12px] text-[#64748B] font-medium">
                        +{selectedUsers.length - 3} more users
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Helper Information Card */}
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-[20px] p-5">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-[#DBEAFE] flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-[#2563EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <p className="text-[13px] font-semibold text-[#0F172A] mb-1">Account Settings</p>
                  <p className="text-[12px] text-[#64748B] leading-relaxed">
                    This account configuration can be updated later from account settings.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateAccountRedesigned;
