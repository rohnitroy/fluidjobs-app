import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Search, Plus, X, MoreVertical, Edit2, Shield, Trash2 } from 'lucide-react';
import SuccessModal from '../SuccessModal';
import ErrorModal from '../ErrorModal';
import PermissionsSelector, { PermissionItem } from './PermissionsSelector';
import UserDetailDrawer from './UserDetailDrawer';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  phone?: string;
  assigned_accounts?: number;
  created_at: string;
}

interface Role {
  value: string;
  label: string;
}

interface Permission {
  name: string;
  description: string;
  category: string;
  has_permission: boolean;
  source: string;
}

interface NewUser {
  name: string;
  email: string;
  role: string;
  phone: string;
  useDefaultPermissions: boolean;
  customPermissions: Permission[];
}

interface AdminUserManagementProps {
  isCompanyDashboard?: boolean;
}

const AdminUserManagement: React.FC<AdminUserManagementProps> = ({ isCompanyDashboard = false }) => {
  // Support both Admin (sessionStorage) and SuperAdmin (localStorage) tokens
  const getToken = () =>
    sessionStorage.getItem('fluidjobs_token') ||
    localStorage.getItem('superadmin_token') ||
    localStorage.getItem('token') || '';
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
  const [userPermissions, setUserPermissions] = useState<Permission[]>([]);
  const [newUser, setNewUser] = useState<NewUser>({ name: '', email: '', role: '', phone: '', useDefaultPermissions: true, customPermissions: [] });
  const [rolePermissions, setRolePermissions] = useState<Permission[]>([]);
  const [showSuccessMessage, setShowSuccessMessage] = useState('');
  const [showErrorMessage, setShowErrorMessage] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState({ title: '', message: '' });
  const [errorMessage, setErrorMessage] = useState({ title: '', message: '' });
  const [emailError, setEmailError] = useState('');
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showEditRoleDropdown, setShowEditRoleDropdown] = useState(false);
  const [editPermissions, setEditPermissions] = useState<Permission[]>([]);
  const [editPermissionsLoading, setEditPermissionsLoading] = useState(false);
  const [userAccounts, setUserAccounts] = useState<any[]>([]);
  const [transferTargetUserId, setTransferTargetUserId] = useState('');
  const [deletingUser, setDeletingUser] = useState(false);
  
  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedUserForDrawer, setSelectedUserForDrawer] = useState<User | null>(null);

  // Action dropdown state
  const [openActionDropdown, setOpenActionDropdown] = useState<number | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    fetchUsers();
    fetchAvailableRoles();
    // Poll every 30s so deletions/creations from other dashboards reflect without manual refresh
    const interval = setInterval(() => fetchUsers(true), 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchUsers = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const token = getToken();
      const response = await fetch(`${API_BASE}/api/admin/users`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setUsers(data);
      } else {
        console.error('Failed to fetch users:', response.status);
        setShowErrorMessage('Failed to fetch users');
      }
    } catch (error) {
      console.error('Error fetching users:', error);
      setShowErrorMessage('Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  const checkEmailExists = async (email: string) => {
    if (!email || !email.includes('@')) {
      setEmailError('');
      return;
    }

    setCheckingEmail(true);
    try {
      const token = getToken();
      const endpoint = isCompanyDashboard ? `${API_BASE}/api/admin/users/check-email` : `${API_BASE}/api/auth/check-username`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(isCompanyDashboard ? { email } : { username: email })
      });
      const data = await response.json();
      
      if (data.exists) {
        setEmailError('This email is already registered.');
      } else {
        setEmailError('');
      }
    } catch (error) {
      console.error('Error checking email:', error);
    } finally {
      setCheckingEmail(false);
    }
  };

  const fetchAvailableRoles = async () => {
    try {
      const token = getToken();
      console.log('Fetching available roles with token:', token ? 'Present' : 'Missing');
      
      // Always use admin endpoint â€” /api/auth/available-roles does not exist
      const endpoint = `${API_BASE}/api/admin/available-roles`;
      
      const response = await fetch(endpoint, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      console.log('Available roles response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Available roles data:', data);
        setAvailableRoles(data);
      } else {
        console.error('Failed to fetch roles:', response.status, await response.text());
        // Fallback roles for company dashboard
        if (isCompanyDashboard) {
          setAvailableRoles([
            { value: 'Admin', label: 'Admin' },
            { value: 'Recruiter', label: 'Recruiter' },
            { value: 'HR', label: 'HR' },
            { value: 'Interviewer', label: 'Interviewer' }
          ]);
        }
      }
    } catch (error) {
      console.error('Error fetching roles:', error);
      // Fallback roles for company dashboard
      if (isCompanyDashboard) {
        setAvailableRoles([
          { value: 'Admin', label: 'Admin' },
          { value: 'Recruiter', label: 'Recruiter' },
          { value: 'HR', label: 'HR' },
          { value: 'Interviewer', label: 'Interviewer' }
        ]);
      }
    }
  };

  const fetchRolePermissions = async (role: string) => {
    if (!role) {
      setRolePermissions([]);
      return;
    }
    
    try {
      const token = getToken();
      console.log('Fetching role permissions for:', role);
      
      // Use different endpoint based on dashboard type
      const endpoint = isCompanyDashboard ? `${API_BASE}/api/auth/roles/${role}/permissions` : `${API_BASE}/api/admin/roles/${role}/permissions`;
      
      const response = await fetch(endpoint, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      console.log('Role permissions response status:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Role permissions data:', data);
        setRolePermissions(data.permissions);
        setNewUser(prev => ({ ...prev, customPermissions: data.permissions }));
      } else {
        console.error('Failed to fetch role permissions:', response.status, await response.text());
        // For company dashboard, show basic permissions structure
        if (isCompanyDashboard) {
          const basicPermissions = [
            { name: 'view_jobs', description: 'View Jobs', category: 'jobs', has_permission: true, source: 'role' },
            { name: 'create_job', description: 'Create Jobs', category: 'jobs', has_permission: role === 'Admin' || role === 'Recruiter', source: 'role' },
            { name: 'view_candidates', description: 'View Candidates', category: 'candidates', has_permission: true, source: 'role' },
            { name: 'manage_candidate_stages', description: 'Manage Candidates', category: 'candidates', has_permission: role === 'Admin' || role === 'HR', source: 'role' }
          ];
          setRolePermissions(basicPermissions);
          setNewUser(prev => ({ ...prev, customPermissions: basicPermissions }));
        }
      }
    } catch (error) {
      console.error('Error fetching role permissions:', error);
      // For company dashboard, show basic permissions structure
      if (isCompanyDashboard) {
        const basicPermissions = [
          { name: 'view_jobs', description: 'View Jobs', category: 'jobs', has_permission: true, source: 'role' },
          { name: 'create_job', description: 'Create Jobs', category: 'jobs', has_permission: role === 'Admin' || role === 'Recruiter', source: 'role' },
          { name: 'view_candidates', description: 'View Candidates', category: 'candidates', has_permission: true, source: 'role' },
          { name: 'manage_candidate_stages', description: 'Manage Candidates', category: 'candidates', has_permission: role === 'Admin' || role === 'HR', source: 'role' }
        ];
        setRolePermissions(basicPermissions);
        setNewUser(prev => ({ ...prev, customPermissions: basicPermissions }));
      }
    }
  };

  const handleRoleChange = (role: string) => {
    setNewUser(prev => ({ ...prev, role }));
    fetchRolePermissions(role);
  };

  const handlePermissionToggle = (permissionName: string, granted: boolean) => {
    setNewUser(prev => ({
      ...prev,
      customPermissions: prev.customPermissions.map(perm =>
        perm.name === permissionName
          ? { ...perm, has_permission: granted }
          : perm
      )
    }));
  };

  const fetchUserPermissions = async (userId: number, role?: string) => {
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}/api/admin/users/${userId}/permissions`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setUserPermissions(data.permissions);
      }
    } catch (error) {
      console.error('Error fetching user permissions:', error);
    }
  };

  const openEditModal = async (user: User) => {
    setSelectedUser(user);
    setShowEditRoleDropdown(false);
    setEditPermissionsLoading(true);
    setShowEditModal(true);
    setIsDrawerOpen(false); // Close drawer when opening edit modal
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/api/admin/users/${user.id}/permissions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setEditPermissions(data.permissions);
      }
    } catch (_) {}
    setEditPermissionsLoading(false);
  };

  const handleCreateUser = async () => {
    try {
      const token = getToken();
      
      // Use different endpoint based on dashboard type
      const endpoint = isCompanyDashboard ? `${API_BASE}/api/auth/users` : `${API_BASE}/api/admin/users`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          phone: newUser.phone,
          useDefaultPermissions: newUser.useDefaultPermissions,
          customPermissions: newUser.useDefaultPermissions ? undefined : newUser.customPermissions
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        setShowSuccessMessage(`User created successfully! Temporary password: ${data.tempPassword}`);
        setShowCreateModal(false);
        setNewUser({ name: '', email: '', role: '', phone: '', useDefaultPermissions: true, customPermissions: [] });
        setRolePermissions([]);
        fetchUsers();
      } else {
        const error = await response.json();
        setShowErrorMessage(error.error || 'Failed to create user');
      }
    } catch (error) {
      console.error('Error creating user:', error);
      setShowErrorMessage('Failed to create user');
    }
  };

  const handleUpdateUser = async () => {
    try {
      const token = getToken();
      // Save basic user info
      const response = await fetch(`${API_BASE}/api/admin/users/${selectedUser?.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(selectedUser)
      });

      if (!response.ok) {
        let errorMsg = 'Failed to update user';
        try { const e = await response.json(); errorMsg = e.error || errorMsg; } catch (_) {}
        setErrorMessage({ title: 'Error', message: errorMsg });
        setShowErrorModal(true);
        return;
      }

      // Save permissions if any were loaded
      if (editPermissions.length > 0) {
        await fetch(`${API_BASE}/api/admin/users/${selectedUser?.id}/permissions`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ permissions: editPermissions.map(p => ({ name: p.name, granted: p.has_permission })) })
        });
      }

      setSuccessMessage({ title: 'Success!', message: 'User updated successfully' });
      setShowSuccessModal(true);
      setShowEditModal(false);
      setSelectedUser(null);
      setEditPermissions([]);
      fetchUsers();
    } catch (error) {
      setErrorMessage({ title: 'Error', message: 'Failed to update user' });
      setShowErrorModal(true);
    }
  };

  const handleDeleteUser = async (user: User) => {
    setSelectedUser(user);
    setTransferTargetUserId('');
    setUserAccounts([]);
    setIsDrawerOpen(false); // Close drawer when opening delete modal
    
    // Fetch user's assigned accounts
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}/api/admin/users/${user.id}/accounts`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setUserAccounts(data.accounts || []);
      } else {
        // If we can't fetch accounts, assume there might be some and show a safe message
        console.warn('Could not fetch user accounts, proceeding with caution');
      }
    } catch (error) {
      console.error('Error fetching user accounts:', error);
    }
    
    setShowDeleteConfirmModal(true);
  };

  const handleRowClick = (user: User) => {
    setSelectedUserForDrawer(user);
    setIsDrawerOpen(true);
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setSelectedUserForDrawer(null);
  };

  const confirmDeleteUser = async () => {
    if (!selectedUser) return;
    
    setDeletingUser(true);
    
    try {
      const token = getToken();
      
      // If user has accounts, transfer them first
      if (userAccounts.length > 0) {
        const targetId = transferTargetUserId ? parseInt(transferTargetUserId) : null;
        
        const transferResponse = await fetch(`${API_BASE}/api/admin/users/${selectedUser.id}/transfer-accounts`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            targetUserId: targetId
          })
        });
        
        if (!transferResponse.ok) {
          const error = await transferResponse.json();
          throw new Error(error.error || 'Failed to transfer accounts');
        }
      }
      
      // Now delete the user
      const response = await fetch(`${API_BASE}/api/admin/users/${selectedUser.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        setShowDeleteConfirmModal(false);
        setSelectedUser(null);
        setUserAccounts([]);
        setTransferTargetUserId('');
        setSuccessMessage({
          title: 'Success!',
          message: userAccounts.length > 0 
            ? 'Accounts transferred and user deleted successfully'
            : 'User deleted successfully'
        });
        setShowSuccessModal(true);
        fetchUsers();
      } else {
        let errorMsg = 'Failed to delete user';
        try {
          const error = await response.json();
          errorMsg = error.error || errorMsg;
          // If accounts exist but weren't loaded, re-fetch and show transfer modal
          if (errorMsg.includes('assigned accounts')) {
            const token2 = getToken();
            const accRes = await fetch(`${API_BASE}/api/admin/users/${selectedUser.id}/accounts`, {
              headers: { Authorization: `Bearer ${token2}` }
            });
            if (accRes.ok) {
              const accData = await accRes.json();
              setUserAccounts(accData.accounts || []);
              setDeletingUser(false);
              return; // Keep modal open with accounts now loaded
            }
          }
        } catch (e) {
          errorMsg = `Failed to delete user (Status: ${response.status})`;
        }
        setShowDeleteConfirmModal(false);
        setErrorMessage({ title: 'Error', message: errorMsg });
        setShowErrorModal(true);
      }
    } catch (error: any) {
      console.error('Error deleting user:', error);
      setShowDeleteConfirmModal(false);
      setErrorMessage({
        title: 'Error',
        message: error.message || 'Failed to delete user'
      });
      setShowErrorModal(true);
    } finally {
      setDeletingUser(false);
    }
  };

  const handleManagePermissions = async (user: User) => {
    setSelectedUser(user);
    await fetchUserPermissions(user.id, user.role);
    setShowPermissionsModal(true);
    setIsDrawerOpen(false); // Close drawer when opening permissions modal
  };

  const handlePermissionChange = (permissionName: string, granted: boolean) => {
    setUserPermissions(prev => 
      prev.map(perm => 
        perm.name === permissionName 
          ? { ...perm, has_permission: granted }
          : perm
      )
    );
  };

  const handleSavePermissions = async () => {
    try {
      const permissions = userPermissions.map(perm => ({
        name: perm.name,
        granted: perm.has_permission
      }));

      const token = getToken();
      const response = await fetch(`${API_BASE}/api/admin/users/${selectedUser?.id}/permissions`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ permissions })
      });
      
      if (response.ok) {
        setShowSuccessMessage('Permissions updated successfully');
        setShowPermissionsModal(false);
      } else {
        const error = await response.json();
        setShowErrorMessage(error.error || 'Failed to update permissions');
      }
    } catch (error) {
      console.error('Error updating permissions:', error);
      setShowErrorMessage('Failed to update permissions');
    }
  };

  const filteredUsers = users.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         user.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = !selectedRole || user.role === selectedRole;
    return matchesSearch && matchesRole;
  });


  const getRoleColor = (role: string) => {
    const colors = {
      'SuperAdmin': 'bg-purple-100 text-purple-800',
      'Admin': 'bg-blue-100 text-blue-800',
      'Recruiter': 'bg-green-100 text-green-800',
      'Sales': 'bg-orange-100 text-orange-800',
      'Interviewer': 'bg-gray-100 text-gray-800',
      'HR': 'bg-pink-100 text-pink-800'
    };
    return colors[role as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">User Management</h2>
          <p className="text-gray-600">Manage users and their permissions</p>
        </div>
        <button
          onClick={() => {
            // Navigate to create-user page using relative path
            const currentPath = window.location.pathname;
            const basePath = currentPath.split('/').slice(0, 2).join('/'); // Get /admin-dashboard or /hr-dashboard etc
            window.location.href = `${basePath}/create-user`;
          }}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 flex items-center space-x-2"
        >
          <Plus size={20} />
          <span>Create New User</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-4 top-3.5 text-gray-400" size={20} />
        <input
          type="text"
          placeholder="Search users by name, email or role..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full max-w-md pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="overflow-auto">
          <table className="w-full">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="text-left py-4 px-4 text-sm font-medium text-gray-900">Name</th>
                <th className="text-left py-4 px-4 text-sm font-medium text-gray-900">Email</th>
                <th className="text-left py-4 px-4 text-sm font-medium text-gray-900">Role</th>
                <th className="text-left py-4 px-4 text-sm font-medium text-gray-900">Date Joined</th>
                <th className="text-left py-4 px-4 text-sm font-medium text-gray-900">Status</th>
                <th className="py-4 px-4"></th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map(user => (
                <tr 
                  key={user.id} 
                  className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => handleRowClick(user)}
                >
                  <td className="py-4 px-4 text-sm text-gray-900">{user.name}</td>
                  <td className="py-4 px-4 text-sm text-gray-600">{user.email}</td>
                  <td className="py-4 px-4 text-sm text-gray-600">{user.role}</td>
                  <td className="py-4 px-4 text-sm text-gray-600">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                  <td className="py-4 px-4">
                    {(user as any).is_active === false
                      ? <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-md text-sm font-medium">Pending Invite</span>
                      : <span className="px-3 py-1 bg-green-100 text-green-700 rounded-md text-sm font-medium">Active</span>
                    }
                  </td>
                  <td className="py-4 px-4 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (openActionDropdown === user.id) {
                          setOpenActionDropdown(null);
                        } else {
                          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                          setDropdownPos({ top: rect.bottom + 4, left: rect.right - 176 });
                          setOpenActionDropdown(user.id);
                        }
                      }}
                      className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                    >
                      <MoreVertical size={16} className="text-gray-500" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Dropdown Portal */}
      {openActionDropdown !== null && ReactDOM.createPortal(
        <>
          <div className="fixed inset-0" style={{ zIndex: 9998 }} onClick={() => setOpenActionDropdown(null)} />
          <div
            className="fixed w-44 bg-white border border-gray-200 rounded-lg shadow-xl py-1"
            style={{ zIndex: 9999, top: dropdownPos.top, left: dropdownPos.left }}
          >
            <button
              onClick={() => {
                const user = filteredUsers.find(u => u.id === openActionDropdown);
                setOpenActionDropdown(null);
                if (user) openEditModal(user);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Edit2 size={14} className="text-blue-600" />
              Edit
            </button>
            <button
              onClick={() => {
                const user = filteredUsers.find(u => u.id === openActionDropdown);
                setOpenActionDropdown(null);
                if (user) handleManagePermissions(user);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Shield size={14} className="text-purple-600" />
              Permissions
            </button>
            <div className="border-t border-gray-100 my-1"></div>
            <button
              onClick={() => {
                const user = filteredUsers.find(u => u.id === openActionDropdown);
                setOpenActionDropdown(null);
                if (user) handleDeleteUser(user);
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
            >
              <Trash2 size={14} className="text-red-600" />
              Delete
            </button>
          </div>
        </>,
        document.body
      )}

      {/* Success/Error Messages - Old style (keeping for backward compatibility) */}
      {showSuccessMessage && (
        <div className="fixed top-4 right-4 bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded z-50">
          <div className="flex justify-between items-center">
            <span>{showSuccessMessage}</span>
            <button onClick={() => setShowSuccessMessage('')}>
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {showErrorMessage && (
        <div className="fixed top-4 right-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded z-50">
          <div className="flex justify-between items-center">
            <span>{showErrorMessage}</span>
            <button onClick={() => setShowErrorMessage('')}>
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full flex flex-col" style={{ maxWidth: '680px', maxHeight: '90vh' }}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Edit User</h2>
                <p className="text-sm text-gray-500 mt-0.5">{selectedUser.email}</p>
              </div>
              <button onClick={() => { setShowEditModal(false); setEditPermissions([]); }} className="text-gray-400 hover:text-gray-600">
                <X size={22} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-auto px-6 py-5">
              <div className="flex gap-5">
                {/* Left — basic fields */}
                <div className="flex-1 space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Name</label>
                    <input
                      type="text"
                      value={selectedUser.name}
                      onChange={(e) => setSelectedUser({ ...selectedUser, name: e.target.value })}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                    <input
                      type="email"
                      value={selectedUser.email}
                      onChange={(e) => setSelectedUser({ ...selectedUser, email: e.target.value })}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Role</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowEditRoleDropdown(v => !v)}
                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg bg-white text-sm text-gray-900 flex items-center justify-between focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      >
                        <span>{selectedUser.role || 'Select role'}</span>
                        <svg className={`w-4 h-4 text-gray-400 transition-transform ${showEditRoleDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {showEditRoleDropdown && (
                        <div className="absolute top-full mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-10 overflow-hidden">
                          {(availableRoles.length > 0
                            ? availableRoles
                            : [
                                { value: 'Admin', label: 'Admin' },
                                { value: 'Recruiter', label: 'Recruiter' },
                                { value: 'HR', label: 'HR' },
                                { value: 'Interviewer', label: 'Interviewer' },
                                { value: 'Sales', label: 'Sales' },
                              ]
                          ).map(r => (
                            <button
                              key={r.value}
                              type="button"
                              onClick={async () => {
                                setSelectedUser({ ...selectedUser, role: r.value });
                                setShowEditRoleDropdown(false);
                                // Reload permissions for new role
                                setEditPermissionsLoading(true);
                                try {
                                  const token = getToken();
                                  const res = await fetch(`${API_BASE}/api/admin/users/${selectedUser.id}/permissions`, {
                                    headers: { Authorization: `Bearer ${token}` }
                                  });
                                  if (res.ok) { const d = await res.json(); setEditPermissions(d.permissions); }
                                } catch (_) {}
                                setEditPermissionsLoading(false);
                              }}
                              className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                                selectedUser.role === r.value
                                  ? 'bg-blue-50 text-blue-700 font-medium'
                                  : 'text-gray-800 hover:bg-gray-50'
                              }`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right — permissions */}
                <div className="flex-1 flex flex-col min-h-0" style={{ maxHeight: '380px' }}>
                  <div className="flex items-center justify-between mb-2 flex-shrink-0">
                    <span className="text-sm font-medium text-gray-700">Permissions</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const token = getToken();
                          try {
                            const res = await fetch(`${API_BASE}/api/admin/users/role-defaults/${selectedUser.role}`, {
                              headers: { Authorization: `Bearer ${token}` }
                            });
                            if (res.ok) { const d = await res.json(); setEditPermissions(d.permissions); }
                          } catch (_) {}
                        }}
                        className="px-2.5 py-1 text-xs bg-blue-100 text-blue-700 hover:bg-blue-200 rounded-md font-medium transition"
                      >
                        Standard
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditPermissions(prev => prev.map(p => ({ ...p, has_permission: p.name.startsWith('view_') })))}
                        className="px-2.5 py-1 text-xs bg-gray-100 text-gray-600 hover:bg-gray-200 rounded-md font-medium transition"
                      >
                        Read-Only
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto border border-gray-200 rounded-lg bg-gray-50">
                    {editPermissionsLoading ? (
                      <div className="flex items-center justify-center h-24">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600" />
                      </div>
                    ) : editPermissions.length === 0 ? (
                      <div className="flex items-center justify-center h-24 text-sm text-gray-400">No permissions loaded</div>
                    ) : (
                      <PermissionsSelector
                        permissions={editPermissions}
                        onChange={(name, granted) =>
                          setEditPermissions(prev => prev.map(p => p.name === name ? { ...p, has_permission: granted } : p))
                        }
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex gap-3 px-6 py-4 border-t border-gray-200 flex-shrink-0">
              <button
                onClick={() => { setShowEditModal(false); setEditPermissions([]); }}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateUser}
                className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition text-sm"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal - SuperAdmin style */}
      <SuccessModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        title={successMessage.title}
        message={successMessage.message}
      />

      {/* Error Modal - SuperAdmin style */}
      <ErrorModal
        isOpen={showErrorModal}
        onClose={() => setShowErrorModal(false)}
        title={errorMessage.title}
        message={errorMessage.message}
      />

      {/* Delete Confirmation Modal - SuperAdmin style */}
      {showDeleteConfirmModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-semibold text-gray-900">Delete User</h2>
              <button
                onClick={() => {
                  setShowDeleteConfirmModal(false);
                  setSelectedUser(null);
                  setUserAccounts([]);
                  setTransferTargetUserId('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-6">
              {userAccounts.length > 0 ? (
                <>
                  <p className="text-sm text-gray-700 mb-4">
                    <strong>{selectedUser.name}</strong> has {userAccounts.length} assigned account(s):
                  </p>
                  <ul className="list-disc list-inside text-sm text-gray-600 mb-4">
                    {userAccounts.map((account) => (
                      <li key={account.account_id}>{account.account_name}</li>
                    ))}
                  </ul>
                  <p className="text-sm text-gray-700 mb-2">
                    Select a user to transfer these accounts to:
                  </p>
                  {!transferTargetUserId && (
                    <p className="text-sm text-amber-600 bg-amber-50 p-2 rounded mb-4">
                      ⚠️ If no user is selected, accounts will be assigned to you
                    </p>
                  )}
                  <div className="mb-4">
                    <select
                      value={transferTargetUserId}
                      onChange={(e) => setTransferTargetUserId(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Select user (or assign to yourself)</option>
                      {users.filter(u => u.id !== selectedUser.id && u.role !== 'SuperAdmin').map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} ({user.email}) - {user.role}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-700 mb-4">
                    Are you sure you want to delete <strong>{selectedUser.name}</strong>?
                  </p>
                  <p className="text-sm text-red-600">
                    This action cannot be undone.
                  </p>
                </>
              )}
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowDeleteConfirmModal(false);
                  setSelectedUser(null);
                  setUserAccounts([]);
                  setTransferTargetUserId('');
                }}
                className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition"
                disabled={deletingUser}
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteUser}
                disabled={deletingUser}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingUser
                  ? 'Deleting...'
                  : userAccounts.length > 0
                    ? (transferTargetUserId ? 'Transfer & Delete' : 'Assign to Me & Delete')
                    : 'Delete User'
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permissions Modal */}
      {showPermissionsModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: '85vh' }}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Manage Permissions</h2>
                <p className="text-sm text-gray-500 mt-0.5">
                  {selectedUser.name} &middot; <span className="capitalize">{selectedUser.role}</span>
                </p>
              </div>
              <button
                onClick={() => { setShowPermissionsModal(false); setSelectedUser(null); }}
                className="text-gray-400 hover:text-gray-600 transition"
              >
                <X size={22} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <PermissionsSelector
                permissions={userPermissions}
                onChange={handlePermissionChange}
                showPresets
                onSetStandard={async () => {
                  // Reset to role defaults
                  const token = getToken();
                  try {
                    const res = await fetch(`${API_BASE}/api/admin/users/role-defaults/${selectedUser.role}`, {
                      headers: { Authorization: `Bearer ${token}` }
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setUserPermissions(data.permissions);
                    }
                  } catch (_) {}
                }}
                onSetReadOnly={() => {
                  setUserPermissions(prev =>
                    prev.map(p => ({ ...p, has_permission: p.name.startsWith('view_') }))
                  );
                }}
              />
            </div>

            {/* Footer */}
            <div className="flex gap-3 px-6 py-4 border-t border-gray-200 flex-shrink-0">
              <button
                onClick={() => { setShowPermissionsModal(false); setSelectedUser(null); }}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePermissions}
                className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition"
              >
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* User Detail Drawer */}
      <UserDetailDrawer
        user={selectedUserForDrawer}
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        onEdit={openEditModal}
        onManagePermissions={handleManagePermissions}
        onDelete={handleDeleteUser}
      />
    </div>
  );
};

export default AdminUserManagement;
