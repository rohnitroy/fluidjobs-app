import React from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import AdminUserManagement from '../../../components/admin/AdminUserManagement';
import { usePermissions } from '../../../contexts/PermissionsContext';

interface AdminDashboardContextType {
    admin: any;
}

const AdminSettings: React.FC = () => {
    const { admin } = useOutletContext<AdminDashboardContextType>();
    const { hasPermission, isLoaded } = usePermissions();

    // Permission-based access control
    const canManageUsers = hasPermission('create_users') || hasPermission('edit_users') || hasPermission('view_users');

    if (!canManageUsers) {
        // Settings is only user management; roles without it get their own profile settings instead of a blank page.
        return isLoaded ? <Navigate to="../profile-settings" replace /> : null;
    }

    return (
        <div className="flex flex-col flex-1 overflow-hidden h-full">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200">
                <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Settings</h1>
                <p className="text-[14px] text-[#6B7280]">Manage your account settings and users</p>
            </div>

            <div className="flex-1 overflow-auto px-8 py-6 space-y-6">
                {/* User Management Section */}
                <div>
                    <h2 className="text-[20px] font-semibold text-gray-900 mb-4">User Management</h2>
                    <div className="bg-white rounded-lg border border-gray-200 p-6">
                        <AdminUserManagement isCompanyDashboard={true} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminSettings;
