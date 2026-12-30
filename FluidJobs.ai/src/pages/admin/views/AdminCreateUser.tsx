import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import SuccessModal from '../../../components/SuccessModal';
import ErrorModal from '../../../components/ErrorModal';
import { usePermissions } from '../../../contexts/PermissionsContext';
import PermissionsSelector, { PermissionItem } from '../../../components/admin/PermissionsSelector';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const AdminCreateUser: React.FC = () => {
    const navigate = useNavigate();
    const { hasPermission, isLoaded } = usePermissions();

    const getToken = () =>
        sessionStorage.getItem('fluidjobs_token') ||
        localStorage.getItem('superadmin_token') ||
        localStorage.getItem('token') || '';

    const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', role: '' });
    const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
    const [availableAccounts, setAvailableAccounts] = useState<any[]>([]);
    const [availableRoles, setAvailableRoles] = useState<{ value: string; label: string }[]>([]);
    const [creatingUser, setCreatingUser] = useState(false);
    const [emailError, setEmailError] = useState('');
    const [checkingEmail, setCheckingEmail] = useState(false);
    const [showCountryCodeDropdown, setShowCountryCodeDropdown] = useState(false);
    const [selectedCountryCode, setSelectedCountryCode] = useState('+91');
    const [showRoleDropdown, setShowRoleDropdown] = useState(false);
    const [availablePermissions, setAvailablePermissions] = useState<PermissionItem[]>([]);
    const [selectedPermissions, setSelectedPermissions] = useState<{ [key: string]: boolean }>({});

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successMessage, setSuccessMessage] = useState({ title: '', message: '' });
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [errorMessage, setErrorMessage] = useState({ title: '', message: '' });

    useEffect(() => {
        const fetchAccounts = async () => {
            try {
                const token = getToken();
                const res = await axios.get<any[]>(`${API_BASE}/api/admin/accounts`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setAvailableAccounts(Array.isArray(res.data) ? res.data : []);
            } catch {}
        };
        const fetchRoles = async () => {
            try {
                const token = getToken();
                const res = await axios.get<{ value: string; label: string }[]>(
                    `${API_BASE}/api/admin/available-roles`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                if (Array.isArray(res.data) && res.data.length > 0) {
                    setAvailableRoles(res.data);
                } else {
                    // Fallback for Admin role
                    setAvailableRoles([
                        { value: 'Recruiter', label: 'Recruiter' },
                        { value: 'HR', label: 'HR' },
                        { value: 'Sales', label: 'Sales' },
                        { value: 'Interviewer', label: 'Interviewer' },
                    ]);
                }
            } catch {
                setAvailableRoles([
                    { value: 'Recruiter', label: 'Recruiter' },
                    { value: 'HR', label: 'HR' },
                    { value: 'Sales', label: 'Sales' },
                    { value: 'Interviewer', label: 'Interviewer' },
                ]);
            }
        };
        fetchAccounts();
        fetchRoles();
    }, []);

    const checkEmailExists = async (email: string) => {
        if (!email || !email.includes('@')) {
            setEmailError('');
            return;
        }

        setCheckingEmail(true);
        try {
            const token = getToken();
            const response = await axios.post<{ exists: boolean }>(`${API_BASE}/api/admin/users/check-email`, 
                { email },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    }
                }
            );

            if (response.data.exists) {
                setEmailError('This email is already registered.');
            } else {
                setEmailError('');
            }
        } catch (error) {
            console.error('Error checking email:', error);
            setEmailError('');
        } finally {
            setCheckingEmail(false);
        }
    };

    const fetchRolePermissions = async (role: string) => {
        if (!role) {
            setAvailablePermissions([]);
            setSelectedPermissions({});
            return;
        }

        try {
            const token = getToken();
            // Fetch ALL permissions with role defaults pre-applied
            const response = await axios.get<{ userId: string; role: string; permissions: PermissionItem[] }>(
                `${API_BASE}/api/admin/users/role-defaults/${role}`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            if (response.data && response.data.permissions) {
                setAvailablePermissions(response.data.permissions);
                const defaults: { [key: string]: boolean } = {};
                response.data.permissions.forEach((perm) => {
                    defaults[perm.name] = perm.has_permission;
                });
                setSelectedPermissions(defaults);
            }
        } catch (error: any) {
            // Fallback: use the existing roles/:role/permissions endpoint
            try {
                const token = getToken();
                const response = await axios.get<{ permissions: PermissionItem[] }>(
                    `${API_BASE}/api/admin/roles/${role}/permissions`,
                    { headers: { 'Authorization': `Bearer ${token}` } }
                );
                if (response.data?.permissions) {
                    setAvailablePermissions(response.data.permissions);
                    const defaults: { [key: string]: boolean } = {};
                    response.data.permissions.forEach((perm) => {
                        defaults[perm.name] = perm.has_permission;
                    });
                    setSelectedPermissions(defaults);
                }
            } catch (fallbackErr: any) {
                console.error('Error fetching role permissions:', fallbackErr.response?.data || fallbackErr.message);
            }
        }
    };


    const handleCreateUser = async () => {
        if (!newUser.name || !newUser.email || !newUser.role) {
            setErrorMessage({
                title: 'Missing Fields',
                message: 'Please fill in all required fields'
            });
            setShowErrorModal(true);
            return;
        }

        if (emailError) {
            setErrorMessage({
                title: 'Email Error',
                message: 'Please use a different email address'
            });
            setShowErrorModal(true);
            return;
        }

        setCreatingUser(true);
        try {
            const token = getToken();
            const response = await axios.post(`${API_BASE}/api/admin/users`, {
                name: newUser.name,
                email: newUser.email,
                phone: newUser.phone,
                role: newUser.role,
                accountIds: selectedAccountIds,
                customPermissions: Object.entries(selectedPermissions).map(([name, granted]) => ({ name, granted, has_permission: granted }))
            }, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            const responseData = response.data as any;
            setNewUser({ name: '', email: '', phone: '', role: '' });
            setEmailError('');
            setAvailablePermissions([]);
            setSelectedPermissions({});
            setSelectedAccountIds([]);
            const inviteLink = responseData.inviteLink;
            setSuccessMessage({
                title: 'User Created!',
                message: responseData.emailSent
                    ? `User created successfully! An invitation email has been sent to ${newUser.email}.`
                    : `User created successfully! Email delivery failed â€” share this invite link manually:\n${inviteLink}`
            });
            setShowSuccessModal(true);
        } catch (error: any) {
            console.error('Error creating user:', error);
            console.error('Error response:', error.response?.data);
            console.error('Error status:', error.response?.status);
            
            let errorMsg = 'Error creating user';
            if (error.response?.status === 401) {
                errorMsg = 'Authentication failed. Please log out and log back in.';
            } else if (error.response?.data?.error) {
                errorMsg = error.response.data.error;
            }
            
            setErrorMessage({
                title: 'Error',
                message: errorMsg
            });
            setShowErrorModal(true);
        } finally {
            setCreatingUser(false);
        }
    };

    if (isLoaded && !hasPermission('create_users')) return <Navigate to="../overview" replace />;

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200">
                <h1 className="text-[24px] font-semibold text-gray-900 mb-1">Create New User</h1>
                <p className="text-[14px] text-[#6B7280]">Add a new user to the system</p>
            </div>
            <div className="flex-1 overflow-auto px-8 py-6">
                <div className="bg-white rounded-lg border border-gray-200 p-6 w-full max-w-6xl mx-auto">
                    <div className="flex gap-6">
                        {/* Left Container - Form Fields */}
                        <div className="flex-1 bg-gray-50 rounded-lg p-6">
                            <h4 className="text-lg font-medium text-gray-900 mb-4">User Details</h4>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Email *</label>
                                    <input
                                        type="email"
                                        value={newUser.email}
                                        onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                                        onBlur={(e) => checkEmailExists(e.target.value)}
                                        className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${emailError ? 'border-red-500' : 'border-gray-300'
                                            }`}
                                        placeholder="Enter email address"
                                    />
                                    {checkingEmail && <p className="text-xs text-blue-500 mt-1">Checking email...</p>}
                                    {emailError && <p className="text-xs text-red-500 mt-1">{emailError}</p>}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Name *</label>
                                    <input
                                        type="text"
                                        value={newUser.name}
                                        onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        placeholder="Enter full name"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
                                    <div className="flex gap-2">
                                        {/* Country Code Dropdown */}
                                        <div className="relative country-code-dropdown-container" style={{ width: '120px' }}>
                                            <button
                                                type="button"
                                                onClick={() => setShowCountryCodeDropdown(!showCountryCodeDropdown)}
                                                className="w-full px-3 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900 flex items-center justify-between"
                                            >
                                                <span className="text-sm">{selectedCountryCode}</span>
                                                <svg className={`w-4 h-4 transition-transform ${showCountryCodeDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                            </button>
                                            {showCountryCodeDropdown && (
                                                <div className="absolute top-full mt-1 w-64 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto z-50">
                                                    <div className="p-2">
                                                        {[
                                                            { code: '+91', country: 'India' },
                                                            { code: '+1', country: 'USA/Canada' },
                                                            { code: '+44', country: 'UK' },
                                                            { code: '+61', country: 'Australia' },
                                                            { code: '+971', country: 'UAE' },
                                                            { code: '+65', country: 'Singapore' },
                                                            { code: '+49', country: 'Germany' },
                                                            { code: '+33', country: 'France' },
                                                            { code: '+81', country: 'Japan' },
                                                            { code: '+86', country: 'China' },
                                                            { code: '+82', country: 'South Korea' },
                                                            { code: '+7', country: 'Russia' },
                                                            { code: '+55', country: 'Brazil' },
                                                            { code: '+27', country: 'South Africa' },
                                                            { code: '+234', country: 'Nigeria' },
                                                            { code: '+92', country: 'Pakistan' },
                                                            { code: '+880', country: 'Bangladesh' },
                                                            { code: '+62', country: 'Indonesia' },
                                                            { code: '+63', country: 'Philippines' },
                                                            { code: '+60', country: 'Malaysia' },
                                                            { code: '+66', country: 'Thailand' },
                                                            { code: '+84', country: 'Vietnam' },
                                                            { code: '+94', country: 'Sri Lanka' },
                                                            { code: '+977', country: 'Nepal' }
                                                        ].map(({ code, country }) => (
                                                            <div
                                                                key={code}
                                                                onClick={() => {
                                                                    setSelectedCountryCode(code);
                                                                    setShowCountryCodeDropdown(false);
                                                                    const phoneWithoutCode = newUser.phone.replace(/^\+\d+/, '');
                                                                    setNewUser({ ...newUser, phone: code + phoneWithoutCode });
                                                                }}
                                                                className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                                            >
                                                                {code} - {country}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                        
                                        {/* Phone Number Input */}
                                        <input
                                            type="tel"
                                            value={newUser.phone}
                                            onChange={(e) => {
                                                setNewUser({ ...newUser, phone: e.target.value });
                                            }}
                                            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                            placeholder="9876543210"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">Role *</label>
                                    <div className="relative role-dropdown-container">
                                        <button
                                            type="button"
                                            onClick={() => setShowRoleDropdown(!showRoleDropdown)}
                                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white text-gray-900 flex items-center justify-between"
                                        >
                                            <span>{newUser.role || 'Select role'}</span>
                                            <svg className={`w-5 h-5 transition-transform ${showRoleDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </button>
                                        {showRoleDropdown && (
                                            <div className="absolute bottom-full mb-1 w-full bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto z-50">
                                                <div className="p-2">
                                                    {availableRoles.map(r => (
                                                        <div
                                                            key={r.value}
                                                            onClick={() => {
                                                                setNewUser({ ...newUser, role: r.value });
                                                                setShowRoleDropdown(false);
                                                                fetchRolePermissions(r.value);
                                                            }}
                                                            className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                                        >
                                                            {r.label}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Account Assignment (optional) */}
                                {availableAccounts.length > 0 && (
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Assign to Account <span className="text-gray-400 font-normal">(optional)</span>
                                        </label>
                                        <div className="space-y-2 max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-2 bg-white">
                                            {availableAccounts.map((acc: any) => (
                                                <label key={acc.account_id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-50 rounded cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedAccountIds.includes(acc.account_id)}
                                                        onChange={(e) => {
                                                            setSelectedAccountIds(prev =>
                                                                e.target.checked
                                                                    ? [...prev, acc.account_id]
                                                                    : prev.filter(id => id !== acc.account_id)
                                                            );
                                                        }}
                                                        className="w-4 h-4 accent-blue-600"
                                                    />
                                                    <span className="text-sm text-gray-800">{acc.account_name || acc.name}</span>
                                                </label>
                                            ))}
                                        </div>
                                        {selectedAccountIds.length > 0 && (
                                            <p className="text-xs text-blue-600 mt-1">{selectedAccountIds.length} account(s) selected</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Right Container - Permissions */}
                        {newUser.role && availablePermissions.length > 0 && (
                            <div className="flex-1 bg-blue-50 rounded-lg p-6 flex flex-col" style={{ maxHeight: '600px' }}>
                                <PermissionsSelector
                                    title={`${newUser.role} Permissions`}
                                    permissions={availablePermissions.map(p => ({
                                        ...p,
                                        has_permission: selectedPermissions[p.name] ?? p.has_permission,
                                    }))}
                                    onChange={(name, granted) =>
                                        setSelectedPermissions(prev => ({ ...prev, [name]: granted }))
                                    }
                                    showPresets
                                    onSetStandard={() => {
                                        const defaults: { [key: string]: boolean } = {};
                                        availablePermissions.forEach(p => { defaults[p.name] = p.has_permission; });
                                        setSelectedPermissions(defaults);
                                    }}
                                    onSetReadOnly={() => {
                                        const readOnly: { [key: string]: boolean } = {};
                                        availablePermissions.forEach(p => { readOnly[p.name] = p.name.startsWith('view_'); });
                                        setSelectedPermissions(readOnly);
                                    }}
                                />
                            </div>
                        )}
                    </div>

                    <hr className="border-gray-200 my-6" />

                    <div className="flex space-x-3">
                        <button
                            onClick={() => {
                                navigate('../settings/user-management');
                            }}
                            className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium transition"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleCreateUser}
                            disabled={creatingUser || !newUser.name || !newUser.email || !newUser.role || !!emailError || checkingEmail}
                            className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                        >
                            <span>{creatingUser ? 'Creating...' : 'Create & Send Invite'}</span>
                        </button>
                    </div>
                </div>
            </div>

            {showSuccessModal && (
                <SuccessModal
                    isOpen={showSuccessModal}
                    title={successMessage.title}
                    message={successMessage.message}
                    onClose={() => {
                        setShowSuccessModal(false);
                        navigate('../settings/user-management');
                    }}
                />
            )}

            {showErrorModal && (
                <ErrorModal
                    isOpen={showErrorModal}
                    title={errorMessage.title}
                    message={errorMessage.message}
                    onClose={() => setShowErrorModal(false)}
                />
            )}
        </div>
    );
};

export default AdminCreateUser;

