import React, { useState, useEffect } from 'react';
import { Mail, Calendar, Video, CheckCircle, RefreshCw, AlertCircle, Check } from 'lucide-react';

interface ConnectionStatus {
  connected: boolean;
  email?: string;
  lastSync?: string;
  profilePhoto?: string;
  name?: string;
}

const GoogleAccountConnection: React.FC = () => {
  const [status, setStatus] = useState<ConnectionStatus>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Check connection status on mount
  useEffect(() => {
    // Restore session from localStorage backup if sessionStorage was lost during OAuth redirect
    const backupToken = localStorage.getItem('fluidjobs_oauth_backup_token');
    const backupUser = localStorage.getItem('fluidjobs_oauth_backup_user');
    if (backupToken && backupUser) {
      // Only restore if sessionStorage is empty (i.e., session was lost)
      if (!sessionStorage.getItem('fluidjobs_token')) {
        sessionStorage.setItem('fluidjobs_token', backupToken);
        sessionStorage.setItem('fluidjobs_user', backupUser);
      }
      // Clean up the backup
      localStorage.removeItem('fluidjobs_oauth_backup_token');
      localStorage.removeItem('fluidjobs_oauth_backup_user');
    }

    checkConnectionStatus();
    
    // Check for OAuth callback success/error in URL
    const params = new URLSearchParams(window.location.search);
    const oauthSuccess = params.get('oauth_success');
    const oauthError = params.get('oauth_error');
    const email = params.get('email');

    if (oauthSuccess === 'true') {
      setSuccess(`Successfully connected ${email || 'your Google account'}!`);
      checkConnectionStatus();
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    } else if (oauthError) {
      setError(getErrorMessage(oauthError));
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const checkConnectionStatus = async () => {
    try {
      setLoading(true);
      // Get token from appropriate storage based on user role
      const token = localStorage.getItem('superadmin_token') || 
                    sessionStorage.getItem('fluidjobs_token') || 
                    localStorage.getItem('token');
      
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/google-oauth/status`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setStatus({
          connected: data.connected,
          email: data.email,
          lastSync: data.lastSync,
          profilePhoto: data.profilePhoto || data.profile_photo || null,
          name: data.name || null
        });
      }
    } catch (err) {
      console.error('Error checking connection status:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => {
    setConnecting(true);
    setError(null);
    setSuccess(null);
    
    // Get token from appropriate storage based on user role
    const token = localStorage.getItem('superadmin_token') || 
                  sessionStorage.getItem('fluidjobs_token') || 
                  localStorage.getItem('token');
    
    if (!token) {
      setError('Authentication token not found. Please login again.');
      setConnecting(false);
      return;
    }
    
    // Persist session to localStorage before navigating away.
    // sessionStorage is lost when the browser navigates to an external origin
    // (Google OAuth consent screen), so we temporarily back it up.
    const userStr = sessionStorage.getItem('fluidjobs_user');
    if (userStr) {
      localStorage.setItem('fluidjobs_oauth_backup_token', token);
      localStorage.setItem('fluidjobs_oauth_backup_user', userStr);
    }
    
    // Redirect to OAuth flow with token as query parameter
    const authUrl = `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/google-oauth/authorize?token=${encodeURIComponent(token)}`;
    window.location.href = authUrl;
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect your Google account? You will no longer be able to send automated emails or schedule calendar events.')) {
      return;
    }

    try {
      setDisconnecting(true);
      setError(null);
      setSuccess(null);
      
      // Get token from appropriate storage based on user role
      const token = localStorage.getItem('superadmin_token') || 
                    sessionStorage.getItem('fluidjobs_token') || 
                    localStorage.getItem('token');
      
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/google-oauth/disconnect`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        setSuccess('Google account disconnected successfully');
        setStatus({ connected: false });
      } else {
        const data = await response.json();
        setError(data.error || 'Failed to disconnect account');
      }
    } catch (err) {
      setError('Failed to disconnect account. Please try again.');
    } finally {
      setDisconnecting(false);
    }
  };

  const getErrorMessage = (errorCode: string): string => {
    const messages: Record<string, string> = {
      'access_denied': 'You denied access to your Google account. Please try again and grant the necessary permissions.',
      'missing_params': 'OAuth callback failed. Please try again.',
      'invalid_state': 'Invalid OAuth state. Please try again.',
      'exchange_failed': 'Failed to exchange authorization code. Please try again.',
      'server_error': 'Server error occurred. Please try again later.'
    };
    return messages[errorCode] || 'An error occurred during connection. Please try again.';
  };

  const formatLastSync = (lastSync?: string): string => {
    if (!lastSync) return 'Never';
    
    const date = new Date(lastSync);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm text-gray-600">Loading integration status...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Alert Messages */}
      {error && (
        <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-800 flex-1">{error}</p>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-3 p-3 bg-green-50 border border-green-200 rounded-xl">
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-green-800 flex-1">{success}</p>
        </div>
      )}

      {status.connected ? (
        /* Connected State - 3 Column Layout */
        <div className="grid grid-cols-1 lg:grid-cols-[30%_37%_33%] gap-4">
          {/* LEFT COLUMN - Account Information */}
          <div className="space-y-3">
            {/* Integration Identity */}
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 bg-white rounded-xl border border-gray-200 flex items-center justify-center flex-shrink-0">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-base font-semibold text-gray-900">Google Workspace</h3>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded-full">
                    <span className="w-1.5 h-1.5 bg-green-600 rounded-full"></span>
                    Connected
                  </span>
                </div>
                <p className="text-sm text-gray-600">Sync emails, calendar and auto-generate Google Meet links.</p>
              </div>
            </div>

            {/* Connected Account Card */}
            <div className="bg-gray-50 rounded-[14px] p-3">
              <p className="text-xs font-medium text-gray-500 mb-2">Connected Account</p>
              <div className="flex items-center gap-3">
                {status.profilePhoto ? (
                  <img
                    src={status.profilePhoto}
                    alt={status.name || status.email || 'Google Account'}
                    className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm flex-shrink-0"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  {status.name && <p className="text-sm font-medium text-gray-900 truncate">{status.name}</p>}
                  <p className="text-xs text-gray-600 truncate">{status.email}</p>
                </div>
              </div>
            </div>

            {/* Last Synced */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Last synced</span>
              <span className="font-medium text-gray-900">{formatLastSync(status.lastSync)}</span>
            </div>
          </div>

          {/* MIDDLE COLUMN - Connected Features */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-gray-900 mb-2">Connected Features</h4>
            
            {/* Feature Cards */}
            <div className="space-y-2.5">
              <div className="bg-white border border-gray-200 rounded-[14px] p-3 flex items-start justify-between gap-3 transition-colors hover:bg-gray-50">
                <div className="flex items-start gap-3 flex-1">
                  <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Mail className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="text-sm font-medium text-gray-900 mb-0.5">Send emails from your Gmail</h5>
                    <p className="text-xs text-gray-600">Send interview invitations and updates</p>
                  </div>
                </div>
                <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
              </div>

              <div className="bg-white border border-gray-200 rounded-[14px] p-3 flex items-start justify-between gap-3 transition-colors hover:bg-gray-50">
                <div className="flex items-start gap-3 flex-1">
                  <div className="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Calendar className="w-4 h-4 text-green-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="text-sm font-medium text-gray-900 mb-0.5">Schedule calendar events</h5>
                    <p className="text-xs text-gray-600">Create and manage interview schedules</p>
                  </div>
                </div>
                <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
              </div>

              <div className="bg-white border border-gray-200 rounded-[14px] p-3 flex items-start justify-between gap-3 transition-colors hover:bg-gray-50">
                <div className="flex items-start gap-3 flex-1">
                  <div className="w-9 h-9 bg-purple-50 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Video className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="text-sm font-medium text-gray-900 mb-0.5">Auto-generate Google Meet links</h5>
                    <p className="text-xs text-gray-600">Automatically create Meet links for interviews</p>
                  </div>
                </div>
                <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN - Sync Status & Actions */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-gray-900">Sync Status</h4>
            
            {/* Status Card - Constrained width to fit container */}
            <div className="bg-green-50 border border-green-200 rounded-[14px] p-3 max-w-[280px]">
              <div className="flex items-start gap-2">
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <RefreshCw className="w-3.5 h-3.5 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="text-xs font-semibold text-gray-900 leading-tight">All systems up to date</h5>
                  <p className="text-[11px] text-gray-600 leading-tight mt-0.5">Everything working smoothly</p>
                </div>
              </div>
            </div>

            {/* Action Button - Narrower to fit container */}
            <button
              className="w-full max-w-[200px] h-10 flex items-center justify-center px-3 bg-white border border-red-300 text-red-600 rounded-[10px] text-sm font-medium hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={handleDisconnect}
              disabled={disconnecting}
            >
              {disconnecting ? (
                <>
                  <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin mr-2"></div>
                  <span>Disconnecting...</span>
                </>
              ) : (
                <span>Disconnect</span>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Disconnected State - Connect Button */
        <div className="flex flex-col items-center justify-center py-8 px-6 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Connect Your Google Account</h3>
          <p className="text-sm text-gray-600 mb-5 max-w-md">
            Enable automated emails, calendar scheduling, and Google Meet link generation for your interviews.
          </p>
          <button
            className="inline-flex items-center justify-center gap-3 px-6 h-12 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleConnect}
            disabled={connecting}
          >
            {connecting ? (
              <>
                <div className="w-5 h-5 border-2 border-gray-700 border-t-transparent rounded-full animate-spin"></div>
                Connecting...
              </>
            ) : (
              <>
                <svg width="20" height="20" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17.64 9.20454C17.64 8.56636 17.5827 7.95272 17.4764 7.36363H9V10.845H13.8436C13.635 11.97 13.0009 12.9231 12.0477 13.5613V15.8195H14.9564C16.6582 14.2527 17.64 11.9454 17.64 9.20454Z" fill="#4285F4"/>
                  <path d="M9 18C11.43 18 13.4673 17.1941 14.9564 15.8195L12.0477 13.5613C11.2418 14.1013 10.2109 14.4204 9 14.4204C6.65591 14.4204 4.67182 12.8372 3.96409 10.71H0.957275V13.0418C2.43818 15.9831 5.48182 18 9 18Z" fill="#34A853"/>
                  <path d="M3.96409 10.71C3.78409 10.17 3.68182 9.59318 3.68182 9C3.68182 8.40682 3.78409 7.83 3.96409 7.29V4.95818H0.957275C0.347727 6.17318 0 7.54773 0 9C0 10.4523 0.347727 11.8268 0.957275 13.0418L3.96409 10.71Z" fill="#FBBC05"/>
                  <path d="M9 3.57955C10.3214 3.57955 11.5077 4.03364 12.4405 4.92545L15.0218 2.34409C13.4632 0.891818 11.4259 0 9 0C5.48182 0 2.43818 2.01682 0.957275 4.95818L3.96409 7.29C4.67182 5.16273 6.65591 3.57955 9 3.57955Z" fill="#EA4335"/>
                </svg>
                Connect Google Account
              </>
            )}
          </button>
          <p className="text-xs text-gray-500 mt-4 flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd"/>
            </svg>
            Your credentials are encrypted and stored securely
          </p>
        </div>
      )}
    </div>
  );
};

export default GoogleAccountConnection;
