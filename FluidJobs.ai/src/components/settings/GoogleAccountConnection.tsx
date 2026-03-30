import React, { useState, useEffect } from 'react';
import './GoogleAccountConnection.css';

interface ConnectionStatus {
  connected: boolean;
  email?: string;
  lastSync?: string;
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
          lastSync: data.lastSync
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
    const authUrl = `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/google-oauth/authorize`;
    
    // Redirect to OAuth flow
    window.location.href = `${authUrl}?token=${token}`;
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
      <div className="google-account-card">
        <div className="loading-state">
          <div className="fluidjobs-loader">
            <div className="loader-logo">FluidJobs.ai</div>
            <div className="loader-bar">
              <div className="loader-progress"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="google-account-card">
      <div className="card-header">
        <div className="header-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
        </div>
        <div className="header-content">
          <h3>Google Account</h3>
          <p>Connect your Google Workspace account to send emails and schedule calendar events</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd"/>
          </svg>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
          </svg>
          <span>{success}</span>
        </div>
      )}

      {status.connected ? (
        <div className="connected-state">
          <div className="status-badge status-connected">
            <span className="status-dot"></span>
            Connected
          </div>
          
          <div className="account-info">
            <div className="info-row">
              <span className="info-label">Email</span>
              <span className="info-value">{status.email}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Last Sync</span>
              <span className="info-value">{formatLastSync(status.lastSync)}</span>
            </div>
          </div>

          <div className="features-list">
            <div className="feature-item">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
              </svg>
              <span>Send emails from your Gmail</span>
            </div>
            <div className="feature-item">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
              </svg>
              <span>Schedule calendar events</span>
            </div>
            <div className="feature-item">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/>
              </svg>
              <span>Auto-generate Google Meet links</span>
            </div>
          </div>

          <button
            className="btn btn-secondary"
            onClick={handleDisconnect}
            disabled={disconnecting}
          >
            {disconnecting ? (
              <>
                <div className="btn-spinner"></div>
                Disconnecting...
              </>
            ) : (
              'Disconnect Account'
            )}
          </button>
        </div>
      ) : (
        <div className="disconnected-state">
          <div className="status-badge status-disconnected">
            <span className="status-dot"></span>
            Not Connected
          </div>

          <div className="benefits-list">
            <h4>Connect to enable:</h4>
            <div className="benefit-item">
              <div className="benefit-icon">📧</div>
              <div className="benefit-content">
                <h5>Automated Emails</h5>
                <p>Send interview invites and updates from your Gmail</p>
              </div>
            </div>
            <div className="benefit-item">
              <div className="benefit-icon">📅</div>
              <div className="benefit-content">
                <h5>Calendar Integration</h5>
                <p>Schedule interviews with automatic Google Meet links</p>
              </div>
            </div>
            <div className="benefit-item">
              <div className="benefit-icon">🔄</div>
              <div className="benefit-content">
                <h5>Email Threading</h5>
                <p>Keep all candidate conversations in your Gmail inbox</p>
              </div>
            </div>
          </div>

          <button
            className="btn btn-primary"
            onClick={handleConnect}
            disabled={connecting}
          >
            {connecting ? (
              <>
                <div className="btn-spinner"></div>
                Connecting...
              </>
            ) : (
              <>
                <svg className="google-logo" width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Connect Google Account
              </>
            )}
          </button>

          <p className="security-note">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd"/>
            </svg>
            Your credentials are encrypted and stored securely. You can disconnect anytime.
          </p>
        </div>
      )}
    </div>
  );
};

export default GoogleAccountConnection;
