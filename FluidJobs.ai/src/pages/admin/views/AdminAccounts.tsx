import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { Users, Building2, Plus, Edit2 } from 'lucide-react';
import { usePermissions } from '../../../contexts/PermissionsContext';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface AdminDashboardContextType {
    accounts: any[];
}

const AdminAccounts: React.FC = () => {
    const { accounts: contextAccounts } = useOutletContext<AdminDashboardContextType>();
    const [accounts, setAccounts] = useState<any[]>(contextAccounts || []);
    const [loading, setLoading] = useState(contextAccounts?.length === 0);
    const navigate = useNavigate();
    const { hasPermission, isLoaded: permissionsLoaded } = usePermissions();

    const user = JSON.parse(
        sessionStorage.getItem('fluidjobs_user') ||
        localStorage.getItem('superadmin') ||
        '{}'
    );
    const role = (user.role || '').toLowerCase();
    const isSuperAdmin = role === 'superadmin';
    // The server lets only Admins and SuperAdmins change accounts
    const canChange = permissionsLoaded && (isSuperAdmin || role === 'admin');
    const canCreateAccounts = canChange && hasPermission('create_accounts');
    const canEditAccounts = canChange && hasPermission('edit_accounts');

    useEffect(() => {
        // If context already has accounts, use them
        if (contextAccounts && contextAccounts.length > 0) {
            setAccounts(contextAccounts);
            setLoading(false);
            return;
        }

        // Otherwise fetch directly
        const fetchAccounts = async () => {
            try {
                setLoading(true);
                const token = sessionStorage.getItem('fluidjobs_token') ||
                    localStorage.getItem('superadmin_token') ||
                    localStorage.getItem('token');
                const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

                // SuperAdmins use the superadmin accounts endpoint
                const url = isSuperAdmin
                    ? `${API_BASE}/api/superadmin/accounts`
                    : `${API_BASE}/api/auth/my-accounts`;

                const res = await fetch(url, { headers });
                const data = await res.json();
                setAccounts(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error('Failed to fetch accounts:', err);
                setAccounts([]);
            } finally {
                setLoading(false);
            }
        };

        fetchAccounts();
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col flex-1 overflow-hidden">
                <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200">
                    <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Accounts</h1>
                </div>
                <div className="flex-1 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Accounts</h1>
                        <p className="text-[14px] text-[#6B7280]">
                            {isSuperAdmin ? 'All client company accounts.' : 'Accounts assigned to you for job management.'}
                        </p>
                    </div>
                    {canCreateAccounts && (
                        <button
                            onClick={() => navigate('new')}
                            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                        >
                            <Plus size={16} />
                            Create Account
                        </button>
                    )}
                </div>
            </div>

            <div className="flex-1 overflow-auto px-8 py-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                    {accounts.length > 0 ? (
                        <div className="grid grid-cols-1 gap-4">
                            {accounts.map((account) => (
                        <div key={account.account_id ?? account.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="flex items-center gap-2">
                                            <Building2 size={18} className="text-blue-500" />
                                            <h3 className="font-semibold text-gray-900">{account.account_name || account.name}</h3>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                                (account.status || 'Active') === 'Active'
                                                    ? 'bg-green-100 text-green-700'
                                                    : 'bg-red-100 text-red-700'
                                            }`}>
                                                {account.status || 'Active'}
                                            </span>
                                            {canEditAccounts && (
                                                <button
                                                    onClick={() => navigate(`edit/${account.account_id ?? account.id}`)}
                                                    className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                    title="Edit Account"
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-4 text-sm text-gray-600 mt-3">
                                        <div>
                                            <span className="font-medium">Active Jobs:</span> {account.active_jobs ?? account.activeJobs ?? 0}
                                        </div>
                                        <div>
                                            <span className="font-medium">Location:</span> {account.locations || 'N/A'}
                                        </div>
                                        <div>
                                            <span className="font-medium">Completed Jobs:</span> {account.completed_jobs || 0}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-8">
                            <Users size={48} className="mx-auto text-gray-400 mb-4" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">No Accounts Found</h3>
                            <p className="text-gray-600">
                                {isSuperAdmin ? 'No accounts have been created yet.' : 'You don\'t have any accounts assigned to you yet.'}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AdminAccounts;
