import React, { useState } from 'react';
import { X, Check, Eye, EyeOff, Mail, ShieldCheck, Lock } from 'lucide-react';
import axios from 'axios';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

// Step indicator
const Step: React.FC<{ num: number; label: string; active: boolean; done: boolean }> = ({ num, label, active, done }) => (
  <div className="flex flex-col items-center gap-1">
    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
      done ? 'bg-green-500 text-white' : active ? 'bg-blue-600 text-white ring-4 ring-blue-100' : 'bg-gray-100 text-gray-400'
    }`}>
      {done ? <Check className="w-4 h-4" /> : num}
    </div>
    <span className={`text-[10px] font-medium ${active ? 'text-blue-600' : done ? 'text-green-600' : 'text-gray-400'}`}>{label}</span>
  </div>
);

const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
  // step: 1 = email, 2 = verify code, 3 = new password
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [success, setSuccess] = useState(false);

  const reset = () => {
    setStep(1); setEmail(''); setCode(''); setNewPassword(''); setConfirmPassword('');
    setError(''); setLoading(false); setSuccess(false);
    onClose();
  };

  const handleSendCode = async () => {
    if (!email.trim()) { setError('Please enter your email'); return; }
    setLoading(true); setError('');
    try {
      await axios.post(`${API_BASE}/api/auth/forgot-password`, { email });
      setStep(2);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Failed to send code. Please try again.');
    } finally { setLoading(false); }
  };

  const handleVerifyCode = async () => {
    if (code.length !== 6) { setError('Please enter the 6-digit code'); return; }
    setLoading(true); setError('');
    try {
      await axios.post(`${API_BASE}/api/auth/verify-reset-code`, { email, code });
      setStep(3);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Invalid or expired code.');
    } finally { setLoading(false); }
  };

  const handleResetPassword = async () => {
    if (!newPassword || !confirmPassword) { setError('Please fill in both fields'); return; }
    if (newPassword !== confirmPassword) { setError('Passwords do not match'); return; }
    if (newPassword.length < 8) { setError('Password must be at least 8 characters'); return; }
    setLoading(true); setError('');
    try {
      await axios.post(`${API_BASE}/api/auth/reset-password`, { email, code, newPassword });
      setSuccess(true);
    } catch (e: any) {
      setError(e.response?.data?.error || 'Failed to reset password.');
    } finally { setLoading(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md relative shadow-2xl overflow-hidden">
        {/* Close */}
        <button onClick={reset} className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors z-10">
          <X className="w-5 h-5" />
        </button>

        {success ? (
          /* ── Success ── */
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Password Updated!</h2>
            <p className="text-gray-500 text-sm mb-6">You can now sign in with your new password.</p>
            <button onClick={reset} className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors">
              Back to Login
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-8 pt-8 pb-6">
              {/* Step indicator */}
              <div className="flex items-center justify-center gap-3 mb-6">
                <Step num={1} label="Email" active={step === 1} done={step > 1} />
                <div className={`h-px w-8 transition-colors ${step > 1 ? 'bg-green-400' : 'bg-gray-200'}`} />
                <Step num={2} label="Verify" active={step === 2} done={step > 2} />
                <div className={`h-px w-8 transition-colors ${step > 2 ? 'bg-green-400' : 'bg-gray-200'}`} />
                <Step num={3} label="Reset" active={step === 3} done={false} />
              </div>

              {/* Icon + title */}
              <div className="text-center mb-6">
                {step === 1 && (
                  <>
                    <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                      <Mail className="w-7 h-7 text-blue-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">Forgot Password?</h2>
                    <p className="text-gray-500 text-sm mt-1">Enter your email to receive a reset code</p>
                  </>
                )}
                {step === 2 && (
                  <>
                    <div className="w-14 h-14 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                      <ShieldCheck className="w-7 h-7 text-indigo-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">Check Your Email</h2>
                    <p className="text-gray-500 text-sm mt-1">We sent a 6-digit code to <span className="font-medium text-gray-700">{email}</span></p>
                  </>
                )}
                {step === 3 && (
                  <>
                    <div className="w-14 h-14 bg-purple-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
                      <Lock className="w-7 h-7 text-purple-600" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900">Create New Password</h2>
                    <p className="text-gray-500 text-sm mt-1">Choose a strong password for your account</p>
                  </>
                )}
              </div>

              {/* Step 1: Email */}
              {step === 1 && (
                <div className="space-y-4">
                  <input
                    type="email"
                    placeholder="your@email.com"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setError(''); }}
                    onKeyDown={e => e.key === 'Enter' && handleSendCode()}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    autoFocus
                  />
                  {error && <p className="text-red-500 text-sm">{error}</p>}
                  <button
                    onClick={handleSendCode}
                    disabled={loading}
                    className="w-full py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Mail className="w-4 h-4" />}
                    {loading ? 'Sending...' : 'Send Reset Code'}
                  </button>
                </div>
              )}

              {/* Step 2: Verify code */}
              {step === 2 && (
                <div className="space-y-4">
                  <div>
                    <input
                      type="text"
                      placeholder="000000"
                      value={code}
                      onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                      onKeyDown={e => e.key === 'Enter' && handleVerifyCode()}
                      className="w-full px-4 py-4 border border-gray-200 rounded-xl text-center text-3xl font-bold tracking-[0.5em] text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                      maxLength={6}
                      autoFocus
                    />
                    <p className="text-xs text-gray-400 text-center mt-2">Enter the 6-digit code from your email</p>
                  </div>
                  {error && <p className="text-red-500 text-sm">{error}</p>}
                  <button
                    onClick={handleVerifyCode}
                    disabled={loading || code.length !== 6}
                    className="w-full py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {loading ? 'Verifying...' : 'Verify Code'}
                  </button>
                  <button onClick={() => { setStep(1); setCode(''); setError(''); }} className="w-full text-sm text-gray-400 hover:text-gray-600 py-1 transition-colors">
                    ← Use a different email
                  </button>
                </div>
              )}

              {/* Step 3: New password */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="relative">
                    <input
                      type={showNew ? 'text' : 'password'}
                      placeholder="New password (min 8 chars)"
                      value={newPassword}
                      onChange={e => { setNewPassword(e.target.value); setError(''); }}
                      className="w-full px-4 py-3 pr-12 border border-gray-200 rounded-xl text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
                      autoFocus
                    />
                    <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                      {showNew ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      placeholder="Confirm new password"
                      value={confirmPassword}
                      onChange={e => { setConfirmPassword(e.target.value); setError(''); }}
                      onKeyDown={e => e.key === 'Enter' && handleResetPassword()}
                      className="w-full px-4 py-3 pr-12 border border-gray-200 rounded-xl text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm"
                    />
                    <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                      {showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {/* Password strength indicator */}
                  {newPassword && (
                    <div className="flex gap-1">
                      {[1,2,3,4].map(i => (
                        <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${
                          newPassword.length >= i * 3
                            ? i <= 2 ? 'bg-red-400' : i === 3 ? 'bg-yellow-400' : 'bg-green-500'
                            : 'bg-gray-100'
                        }`} />
                      ))}
                    </div>
                  )}
                  {error && <p className="text-red-500 text-sm">{error}</p>}
                  <button
                    onClick={handleResetPassword}
                    disabled={loading}
                    className="w-full py-3 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Lock className="w-4 h-4" />}
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordModal;
