import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import SuccessModal from '../../../components/SuccessModal';
import ErrorModal from '../../../components/ErrorModal';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const AdminCreateUser: React.FC = () => {
    const navigate = useNavigate();

    const [newUser, setNewUser] = useState({ name: '', email: '', phone: '', role: '' });
    const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
    const [availableAccounts, setAvailableAccounts] = useState<any[]>([]);
    const [creatingUser, setCreatingUser] = useState(false);
    const [emailError, setEmailError] = useState('');
    const [checkingEmail, setCheckingEmail] = useState(false);
    const [showCountryCodeDropdown, setShowCountryCodeDropdown] = useState(false);
    const [selectedCountryCode, setSelectedCountryCode] = useState('+91');
    const [showRoleDropdown, setShowRoleDropdown] = useState(false);
    const [availablePermissions, setAvailablePermissions] = useState<any[]>([]);
    const [selectedPermissions, setSelectedPermissions] = useState<{ [key: string]: boolean }>({});

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successMessage, setSuccessMessage] = useState({ title: '', message: '' });
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [errorMessage, setErrorMessage] = useState({ title: '', message: '' });

    useEffect(() => {
        const fetchAccounts = async () => {
            try {
                const token = sessionStorage.getItem('fluidjobs_token');
                const res = await axios.get<any[]>(`${API_BASE}/api/admin/accounts`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setAvailableAccounts(Array.isArray(res.data) ? res.data : []);
            } catch {}
        };
        fetchAccounts();
    }, []);

    const checkEmailExists = async (email: string) => {
        if (!email || !email.includes('@')) {
            setEmailError('');
            return;
        }

        setCheckingEmail(true);
        try {
            const token = sessionStorage.getItem('fluidjobs_token');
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
            const token = sessionStorage.getItem('fluidjobs_token');
            const response = await axios.get<{ permissions: any[] }>(`${API_BASE}/api/admin/roles/${role}/permissions`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.data && response.data.permissions) {
                setAvailablePermissions(response.data.permissions);
                const defaultPermissions: { [key: string]: boolean } = {};
                response.data.permissions.forEach((perm: any) => {
                    defaultPermissions[perm.name] = perm.has_permission;
                });
                setSelectedPermissions(defaultPermissions);
            }
        } catch (error: any) {
            console.error('Error fetching role permissions:', error.response?.data || error.message);
        }
    };

    const handlePermissionToggle = (permissionName: string, granted: boolean) => {
        setSelectedPermissions(prev => ({
            ...prev,
            [permissionName]: granted
        }));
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
            const token = sessionStorage.getItem('fluidjobs_token');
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
                    : `User created successfully! Email delivery failed — share this invite link manually:\n${inviteLink}`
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

    return (
        <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-shrink-0 bg-white px-8 py-6 border-b border-gray-200 shadow-sm">
                <h1 className="text-3xl font-semibold text-gray-900">Create New User</h1>
                <p className="text-gray-600">Add a new user to the system</p>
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
                                                    {['Recruiter', 'HR', 'Sales', 'Interviewer'].map(role => (
                                                        <div
                                                            key={role}
                                                            onClick={() => {
                                                                setNewUser({ ...newUser, role });
                                                                setShowRoleDropdown(false);
                                                                fetchRolePermissions(role);
                                                            }}
                                                            className="px-3 py-2 hover:bg-blue-100 cursor-pointer text-sm rounded text-gray-900 bg-white mb-1 transition-colors duration-200"
                                                        >
                                                            {role}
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
                            <div className="flex-1 bg-blue-50 rounded-lg p-6">
                                <div className="flex justify-between items-center mb-4">
                                    <h4 className="text-lg font-medium text-blue-900">{newUser.role} Permissions</h4>
                                    <div className="flex space-x-2">
                                        <button
                                            onClick={() => {
                                                const defaults: { [key: string]: boolean } = {};
                                                availablePermissions.forEach(p => defaults[p.name] = p.has_permission);
                                                setSelectedPermissions(defaults);
                                            }}
                                            className="px-2 py-1 text-xs bg-blue-100 text-blue-700 hover:bg-blue-200 rounded font-medium"
                                        >
                                            Standard
                                        </button>
                                        <button
                                            onClick={() => {
                                                const readOnly: { [key: string]: boolean } = {};
                                                availablePermissions.forEach(p => readOnly[p.name] = p.name.startsWith('view_'));
                                                setSelectedPermissions(readOnly);
                                            }}
                                            className="px-2 py-1 text-xs bg-gray-200 text-gray-700 hover:bg-gray-300 rounded font-medium"
                                        >
                                            Read-Only
                                        </button>
                                    </div>
                                </div>
                                <div className="max-h-96 overflow-y-auto space-y-4">
                                    {Object.entries(availablePermissions.reduce((acc: Record<string, any[]>, perm: any) => {
                                        if (!acc[perm.category]) acc[perm.category] = [];
                                        acc[perm.category].push(perm);
                                        return acc;
                                    }, {})).map(([category, permissions]) => (
                                        <div key={category} className="bg-white rounded-lg p-4">
                                            <h5 className="text-sm font-semibold text-gray-800 mb-3 capitalize">
                                                {category.replace('_', ' ')}
                                            </h5>
                                            <div className="space-y-2">
                                                {(permissions as any[]).map((perm: any) => (
                                                    <div key={perm.name} className="flex items-center justify-between p-2 bg-gray-50 rounded text-sm">
                                                        <div className="flex-1">
                                                            <span className="font-medium text-gray-700">{perm.description}</span>
                                                            <div className="text-xs text-gray-500 mt-1">
                                                                {perm.source === 'custom' ? 'Custom' : 'Role Default'}
                                                            </div>
                                                        </div>
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedPermissions[perm.name] || false}
                                                            onChange={(e) => handlePermissionToggle(perm.name, e.target.checked)}
                                                            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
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
