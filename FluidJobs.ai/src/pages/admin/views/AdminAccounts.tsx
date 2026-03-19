import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Users, Building2 } from 'lucide-react';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

interface AdminDashboardContextType {
    accounts: any[];
}

const AdminAccounts: React.FC = () => {
    const { accounts: contextAccounts } = useOutletContext<AdminDashboardContextType>();
    const [accounts, setAccounts] = useState<any[]>(contextAccounts || []);
    const [loading, setLoading] = useState(contextAccounts?.length === 0);

    const user = JSON.parse(
        sessionStorage.getItem('fluidjobs_user') ||
        localStorage.getItem('superadmin') ||
        '{}'
    );
    const role = (user.role || '').toLowerCase();
    const isSuperAdmin = role === 'superadmin';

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
                <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200 shadow-sm">
                    <h1 className="text-3xl font-semibold text-gray-900">Accounts</h1>
                </div>
                <div className="flex-1 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200 shadow-sm">
                <h1 className="text-3xl font-semibold text-gray-900">Accounts</h1>
                <p className="text-gray-600">
                    {isSuperAdmin ? 'All client company accounts.' : 'Accounts assigned to you for job management.'}
                </p>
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
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                            (account.status || 'Active') === 'Active'
                                                ? 'bg-green-100 text-green-700'
                                                : 'bg-red-100 text-red-700'
                                        }`}>
                                            {account.status || 'Active'}
                                        </span>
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
