import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { Eye, EyeOff, Loader2, CheckCircle2, XCircle } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL || 'https://api.fluidjobs.ai';

const rules = [
  { key: 'length',    label: 'At least 8 characters',       test: (p: string) => p.length >= 8 },
  { key: 'upper',     label: 'Contains uppercase letter',    test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower',     label: 'Contains lowercase letter',    test: (p: string) => /[a-z]/.test(p) },
  { key: 'number',    label: 'Contains a number',            test: (p: string) => /[0-9]/.test(p) },
  { key: 'special',   label: 'Contains special character',   test: (p: string) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p) },
];

const AcceptInvite: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [isValidating, setIsValidating] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [inviteData, setInviteData] = useState<{ email: string; role: string } | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) { setTokenError('No invitation token provided.'); setIsValidating(false); return; }
    axios.get<{ valid: boolean; email: string; role: string }>(`${API}/api/auth/validate-invite/${token}`)
      .then(r => { if (r.data.valid) setInviteData({ email: r.data.email, role: r.data.role }); })
      .catch(e => setTokenError(e.response?.data?.message || 'Invalid or expired invitation link.'))
      .then(() => setIsValidating(false), () => setIsValidating(false));
  }, [token]);

  const ruleResults = useMemo(() => rules.map(r => ({ ...r, passed: r.test(password) })), [password]);
  const allPassed = ruleResults.every(r => r.passed);
  const passedCount = ruleResults.filter(r => r.passed).length;
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  const strength = passedCount <= 1 ? 'Weak' : passedCount <= 3 ? 'Medium' : 'Strong';
  const strengthColor = passedCount <= 1 ? '#ef4444' : passedCount <= 3 ? '#f59e0b' : '#22c55e';
  const strengthWidth = `${(passedCount / rules.length) * 100}%`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!allPassed || !passwordsMatch) return;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      await axios.post(`${API}/api/auth/accept-invite`, { token, password });
      setSuccess(true);
    } catch (err: any) {
      setSubmitError(err.response?.data?.error || 'Failed to set password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isValidating) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center">
        <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
        <p className="text-gray-600 font-medium">Validating your invitation...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex items-center justify-center gap-3 mt-6">
          <img src="/images/FLuid Live Icon light theme.png" alt="FluidJobs.ai" className="w-10 h-10 object-contain" />
          <h2 className="text-3xl font-semibold" style={{ color: '#2563EB' }}>FluidJobs.ai</h2>
        </div>
        <h2 className="mt-2 text-center text-xl font-medium text-gray-600">Welcome to the team</h2>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">

          {tokenError ? (
            <div className="text-center">
              <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md mb-6">{tokenError}</div>
              <Link to="/login" className="text-blue-600 hover:text-blue-500 font-medium">Go to Login Page</Link>
            </div>
          ) : success ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-16 w-16 text-green-500 mb-4" />
              <h3 className="text-xl font-medium text-gray-900 mb-2">Password Set Successfully!</h3>
              <p className="text-gray-500 mb-6">Your account is ready. Log in with your credentials.</p>
              <button onClick={() => navigate('/login')} className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium transition">
                Go to Login Page
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6 text-center">
                <p className="text-sm text-gray-600">Setting up account for:<br />
                  <span className="font-semibold text-gray-900">{inviteData?.email}</span>
                </p>
                <span className="text-xs text-blue-600 bg-blue-50 inline-block px-2 py-1 rounded mt-2 uppercase tracking-wide font-semibold">
                  Role: {inviteData?.role}
                </span>
              </div>

              <form className="space-y-5" onSubmit={handleSubmit}>
                {/* Password field */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Create Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => { setPassword(e.target.value); setTouched(true); }}
                      className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter password"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Strength bar */}
                  {password.length > 0 && (
                    <div className="mt-2">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-xs text-gray-500">Password strength</span>
                        <span className="text-xs font-semibold" style={{ color: strengthColor }}>{strength}</span>
                      </div>
                      <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-300" style={{ width: strengthWidth, backgroundColor: strengthColor }} />
                      </div>
                    </div>
                  )}

                  {/* Rule checklist */}
                  {(touched || password.length > 0) && (
                    <ul className="mt-3 space-y-1">
                      {ruleResults.map(r => (
                        <li key={r.key} className="flex items-center gap-2 text-xs">
                          {r.passed
                            ? <CheckCircle2 className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />
                            : <XCircle className="h-3.5 w-3.5 text-red-400 flex-shrink-0" />}
                          <span className={r.passed ? 'text-green-700' : 'text-red-500'}>{r.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Confirm password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      className={`w-full px-3 py-2 pr-10 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        confirmPassword.length > 0
                          ? passwordsMatch ? 'border-green-400' : 'border-red-400'
                          : 'border-gray-300'
                      }`}
                      placeholder="Re-enter password"
                    />
                    <button type="button" onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600">
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmPassword.length > 0 && !passwordsMatch && (
                    <p className="mt-1 text-xs text-red-500">Passwords do not match</p>
                  )}
                  {confirmPassword.length > 0 && passwordsMatch && (
                    <p className="mt-1 text-xs text-green-600">Passwords match ✓</p>
                  )}
                </div>

                {submitError && (
                  <div className="bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded-md text-sm">{submitError}</div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || !allPassed || !passwordsMatch}
                  className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white transition
                    bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed
                    focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Set Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AcceptInvite;
