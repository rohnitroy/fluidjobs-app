import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ForgotPasswordModal from '../ForgotPasswordModal';
import { useAuth } from '../../contexts/AuthProvider';
import Loader from '../Loader';
import { usePermissions } from '../../contexts/PermissionsContext';

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const GoogleIcon: React.FC = () => (
    <svg className="w-5 h-5" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
        <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12 c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24 c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
        <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657 C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
        <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36 c-5.222,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
        <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.574 c0,0,0,0,0,0l6.19,5.238c-0.438-0.382,6.355-5.938,6.355-15.812C44,22.659,43.862,21.35,43.611,20.083z" />
    </svg>
);

const LinkedInIcon: React.FC = () => (
    <svg className="w-5 h-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#0A66C2">
        <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"></path>
    </svg>
);

const EyeIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
    </svg>
);

const EyeOffIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
    </svg>
);

const handleGoogleSignIn = (role: string = 'Candidate') => {
    window.location.href = `${API_BASE}/api/auth/google?role=${role}`;
};

const handleLinkedInSignIn = (role: string = 'Candidate') => {
    window.location.href = `${API_BASE}/api/auth/linkedin?role=${role}`;
};

interface LoginSignUpFormProps {
    onNavigateToDashboard?: () => void;
    onNavigateToComingSoon?: () => void;
    onNavigateToRegistrationSuccess?: () => void;
}

const LoginSignUpForm: React.FC<LoginSignUpFormProps> = ({ onNavigateToDashboard, onNavigateToComingSoon, onNavigateToRegistrationSuccess }) => {
    const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [wakingUp, setWakingUp] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();
    const { loadPermissions } = usePermissions();

    // Fetch with a timeout — returns Response or throws on timeout
    const fetchWithTimeout = (url: string, options: RequestInit, ms = 15000): Promise<Response> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (loading) return;

        setError('');
        setLoading(true);
        setWakingUp(false);

        // Show "waking up" hint after 4 seconds if still loading
        const wakeTimer = setTimeout(() => setWakingUp(true), 4000);

        try {
            // Try superadmin login first
            try {
                const superadminResponse = await fetchWithTimeout(`${API_BASE}/api/superadmin/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });

                if (superadminResponse.ok) {
                    const data = await superadminResponse.json();
                    localStorage.setItem('superadmin_token', data.token);
                    const adminData = { ...data.admin, role: data.admin?.role || 'superadmin' };
                    localStorage.setItem('superadmin', JSON.stringify(adminData));
                    navigate('/superadmin');
                    return;
                } else if (superadminResponse.status !== 401) {
                    superadminResponse.json().catch(() => null).then(d =>
                        console.warn('[SuperAdmin login] Server error:', d?.error)
                    );
                }
            } catch (superadminError: any) {
                if (superadminError?.name === 'AbortError') throw new Error('Server is taking too long to respond. It may be waking up — please try again in 30 seconds.');
                console.log('SuperAdmin login network error, trying other logins...');
            }

            // Try admin login
            try {
                const adminResponse = await fetchWithTimeout(`${API_BASE}/api/auth/admin/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });

                if (adminResponse.ok) {
                    const data = await adminResponse.json();
                    // Clear any stale superadmin session from localStorage
                    localStorage.removeItem('superadmin_token');
                    localStorage.removeItem('superadmin');
                    localStorage.setItem('token', data.token);
                    sessionStorage.setItem('fluidjobs_token', data.token);
                    sessionStorage.setItem('fluidjobs_user', JSON.stringify(data.user));
                    window.dispatchEvent(new Event('userUpdated'));
                    await loadPermissions();
                    const userRole = data.user?.role;
                    let dashboardPath = '/admin-dashboard';
                    if (userRole === 'Interviewer') dashboardPath = '/interviewer-dashboard';
                    else if (userRole === 'Recruiter') dashboardPath = '/recruiter-dashboard';
                    else if (userRole === 'Sales') dashboardPath = '/sales-dashboard';
                    else if (userRole === 'HR') dashboardPath = '/hr-dashboard';
                    setTimeout(() => navigate(dashboardPath), 100);
                    return;
                }
            } catch (adminError: any) {
                if (adminError?.name === 'AbortError') throw new Error('Server is taking too long to respond. It may be waking up — please try again in 30 seconds.');
                console.log('❌ Admin login network error:', adminError);
            }

            throw new Error('Invalid email or password. Please check your credentials and try again.');
        } catch (err: any) {
            setError(err.message || 'Login failed');
        } finally {
            clearTimeout(wakeTimer);
            setLoading(false);
            setWakingUp(false);
        }
    };

    return (
        <div className="w-full md:w-1/2 flex flex-col bg-white relative px-8 py-10 sm:px-12 lg:px-16">
            {/* Logo */}
            <div className="flex items-center justify-center gap-2 mb-8">
                <img src="/images/FLuid Live Icon light theme.png" alt="FluidJobs.ai Logo" className="h-7 w-7 object-contain" />
                <span className="text-xl font-bold text-brand-blue">fluidjobs.ai</span>
            </div>

            <div className="w-full max-w-sm mx-auto flex-1 flex flex-col justify-center">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-semibold tracking-tight text-slate-900 mb-2">Welcome Back</h1>
                    <p className="text-sm text-slate-500">Sign in to access your dashboard</p>
                </div>

                {error && (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                        {error}
                    </div>
                )}

                <form className="space-y-4" onSubmit={handleSubmit}>
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">Username</label>
                        <div className="relative">
                            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            <input
                                id="login-email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 transition"
                                placeholder="enter email address or phone no."
                                autoComplete="username"
                                required
                            />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                        <div className="relative">
                            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                            <input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full h-11 pl-10 pr-11 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 transition"
                                placeholder="enter password"
                                autoComplete="current-password"
                                required
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                            >
                                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                            </button>
                        </div>
                        <div className="flex justify-end mt-2">
                            <button type="button" onClick={() => setIsForgotPasswordOpen(true)} className="text-sm text-brand-blue hover:underline">
                                Forgot Your Password?
                            </button>
                        </div>
                    </div>
                    <button
                        type="submit"
                        className="w-full h-11 rounded-lg bg-brand-blue text-white text-sm font-semibold hover:bg-brand-blue-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                        disabled={loading}
                    >
                        {loading ? (
                            <svg className="animate-spin h-5 w-5 mx-auto text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                        ) : 'Log In'}
                    </button>
                    {wakingUp && (
                        <p className="text-xs text-center text-slate-500">
                            ⏳ Server is waking up, this may take up to 30 seconds...
                        </p>
                    )}
                </form>

                <div className="flex items-center gap-3 my-6">
                    <hr className="flex-1 border-slate-200" />
                    <span className="text-sm text-slate-500">Or Login With</span>
                    <hr className="flex-1 border-slate-200" />
                </div>

                <div className="grid grid-cols-2 gap-3 mb-6">
                    <button type="button" onClick={() => handleGoogleSignIn('Candidate')} aria-label="Log in with Google" className="h-11 rounded-lg border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 transition-colors">
                        <GoogleIcon />
                    </button>
                    <button type="button" onClick={() => handleLinkedInSignIn('Candidate')} aria-label="Log in with LinkedIn" className="h-11 rounded-lg border border-slate-300 bg-white flex items-center justify-center hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40 transition-colors">
                        <LinkedInIcon />
                    </button>
                </div>

                <div className="text-center text-sm text-slate-500">
                    <span>Don't Have An Account? </span>
                    <button onClick={() => navigate('/candidate-registration')} className="font-medium text-brand-blue hover:underline">Register as a Candidate</button>
                    <br />
                    <span>Or, </span>
                    <button onClick={onNavigateToComingSoon} className="font-medium text-brand-blue hover:underline">Register as a Company.</button>
                </div>
            </div>
            <ForgotPasswordModal isOpen={isForgotPasswordOpen} onClose={() => setIsForgotPasswordOpen(false)} />
        </div>
    );
};

export default LoginSignUpForm;