import React, { useState, useEffect } from 'react';
import { X, Mail, Calendar, Clock, Shield, CheckCircle, Edit2, MoreVertical, User as UserIcon } from 'lucide-react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  phone?: string;
  assigned_accounts?: number;
  created_at: string;
  is_active?: boolean;
}

interface Permission {
  name: string;
  description: string;
  category: string;
  has_permission: boolean;
  source: string;
}

interface UserDetailDrawerProps {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (user: User) => void;
  onManagePermissions: (user: User) => void;
  onDelete: (user: User) => void;
}

const UserDetailDrawer: React.FC<UserDetailDrawerProps> = ({
  user,
  isOpen,
  onClose,
  onEdit,
  onManagePermissions,
  onDelete
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'permissions' | 'activity'>('profile');
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  const getToken = () =>
    sessionStorage.getItem('fluidjobs_token') ||
    localStorage.getItem('superadmin_token') ||
    localStorage.getItem('token') || '';

  useEffect(() => {
    if (user && isOpen && activeTab === 'permissions') {
      fetchUserPermissions();
    }
  }, [user, isOpen, activeTab]);

  const fetchUserPermissions = async () => {
    if (!user) return;
    
    setLoadingPermissions(true);
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}/api/admin/users/${user.id}/permissions`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setPermissions(data.permissions || []);
      }
    } catch (error) {
      console.error('Error fetching permissions:', error);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleBadgeClass = (role: string) => {
    const colors: Record<string, string> = {
      'SuperAdmin': 'bg-purple-100 text-purple-700 border-purple-200',
      'Admin': 'bg-blue-100 text-blue-700 border-blue-200',
      'Recruiter': 'bg-green-100 text-green-700 border-green-200',
      'Sales': 'bg-orange-100 text-orange-700 border-orange-200',
      'Interviewer': 'bg-gray-100 text-gray-700 border-gray-200',
      'HR': 'bg-pink-100 text-pink-700 border-pink-200'
    };
    return colors[role] || 'bg-gray-100 text-gray-700 border-gray-200';
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: 'numeric' 
    });
  };

  const getRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return `${Math.floor(diffDays / 365)} years ago`;
  };

  const groupPermissionsByCategory = (perms: Permission[]) => {
    const grouped: Record<string, Permission[]> = {};
    perms.forEach(perm => {
      if (!grouped[perm.category]) {
        grouped[perm.category] = [];
      }
      grouped[perm.category].push(perm);
    });
    return grouped;
  };

  if (!user) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black transition-opacity duration-200 z-40 ${
          isOpen ? 'opacity-30' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div
        className={`fixed right-0 top-0 h-full w-[380px] bg-white shadow-[-8px_0_24px_rgba(0,0,0,0.08)] border-l border-gray-200 z-50 transform transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex-shrink-0 px-4 py-4 border-b border-gray-200">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3 flex-1">
                {/* Avatar */}
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-semibold text-base flex-shrink-0">
                  {getInitials(user.name)}
                </div>
                
                {/* Name & Email */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-semibold text-gray-900 truncate">{user.name}</h3>
                  <p className="text-xs text-gray-500 truncate">{user.email}</p>
                </div>
              </div>

              {/* Close Button */}
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0 ml-2"
              >
                <X size={20} />
              </button>
            </div>

            {/* Badges */}
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md text-xs font-medium border ${getRoleBadgeClass(user.role)}`}>
                {user.role}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                user.is_active === false
                  ? 'bg-amber-100 text-amber-700 border border-amber-200'
                  : 'bg-green-100 text-green-700 border border-green-200'
              }`}>
                {user.is_active === false ? 'Pending' : 'Active'}
              </span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex-shrink-0 border-b border-gray-200">
            <div className="flex">
              {(['profile', 'permissions', 'activity'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 px-4 py-3 text-sm font-medium transition-colors relative ${
                    activeTab === tab
                      ? 'text-blue-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  {activeTab === tab && (
                    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto">
            {activeTab === 'profile' && (
              <div className="p-4 space-y-4">
                {/* Basic Information Card */}
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">Basic Information</h4>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <UserIcon size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Full Name</p>
                        <p className="text-sm font-medium text-gray-900 truncate">{user.name}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-start gap-3">
                      <Mail size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Email</p>
                        <p className="text-sm font-medium text-gray-900 truncate">{user.email}</p>
                      </div>
                    </div>

                    {user.phone && (
                      <div className="flex items-start gap-3">
                        <svg className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500">Phone</p>
                          <p className="text-sm font-medium text-gray-900">{user.phone}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-3">
                      <Shield size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Role</p>
                        <p className="text-sm font-medium text-gray-900">{user.role}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Calendar size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Date Joined</p>
                        <p className="text-sm font-medium text-gray-900">{formatDate(user.created_at)}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{getRelativeTime(user.created_at)}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Clock size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Last Active</p>
                        <p className="text-sm font-medium text-gray-900">2 hours ago</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <CheckCircle size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-500">Status</p>
                        <p className="text-sm font-medium text-gray-900">
                          {user.is_active === false ? 'Pending Invite' : 'Active'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'permissions' && (
              <div className="p-4">
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">Permissions Summary</h4>
                  
                  {loadingPermissions ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                    </div>
                  ) : permissions.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-4">No permissions loaded</p>
                  ) : (
                    <div className="space-y-3">
                      {Object.entries(groupPermissionsByCategory(permissions)).map(([category, perms]) => (
                        <div key={category}>
                          <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">
                            {category}
                          </p>
                          <div className="space-y-2">
                            {perms.map((perm) => (
                              <div key={perm.name} className="flex items-center gap-2">
                                <CheckCircle 
                                  size={14} 
                                  className={perm.has_permission ? 'text-green-600' : 'text-gray-300'} 
                                />
                                <span className={`text-sm ${perm.has_permission ? 'text-gray-900' : 'text-gray-400'}`}>
                                  {perm.description}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'activity' && (
              <div className="p-4">
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <h4 className="text-sm font-semibold text-gray-900 mb-3">Recent Activity</h4>
                  <p className="text-sm text-gray-500 text-center py-4">No recent activity</p>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex-shrink-0 p-4 border-t border-gray-200 space-y-2">
            <button
              onClick={() => onEdit(user)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm"
            >
              <Edit2 size={16} />
              Edit User
            </button>

            <div className="relative">
              <button
                onClick={() => setShowActionsMenu(!showActionsMenu)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors text-sm"
              >
                <MoreVertical size={16} />
                More Actions
              </button>

              {showActionsMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setShowActionsMenu(false)}
                  />
                  <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden z-20">
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        // Change role logic here
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      Change Role
                    </button>
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        onManagePermissions(user);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      Manage Permissions
                    </button>
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        // Deactivate user logic here
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      Deactivate User
                    </button>
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        onDelete(user);
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors border-t border-gray-100"
                    >
                      Delete User
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default UserDetailDrawer;
