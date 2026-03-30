const express = require('express');
const router = express.Router();
const googleOAuthService = require('../services/googleOAuthService');
const { authenticateToken } = require('../middleware/auth');

/**
 * GET /api/google-oauth/authorize
 * Start OAuth flow - redirects user to Google consent screen
 * Token can be passed via Authorization header OR as a cookie
 */
router.get('/authorize', async (req, res) => {
  try {
    // Try to get token from Authorization header first
    let token = req.headers.authorization?.replace('Bearer ', '');
    
    // If no token in header, try to get from cookie
    if (!token && req.cookies?.fluidjobs_token) {
      token = req.cookies.fluidjobs_token;
    }

    // If still no token, try from session storage (passed via query for OAuth flow)
    if (!token && req.query.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    // Verify token and get user
    const jwt = require('jsonwebtoken');
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const userId = decoded?.id;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    // Generate authorization URL
    const authUrl = googleOAuthService.getAuthorizationUrl(userId);

    console.log(`🔐 User ${userId} starting OAuth flow`);

    // Redirect to Google OAuth consent screen
    res.redirect(authUrl);
  } catch (error) {
    console.error('❌ Error starting OAuth flow:', error);
    res.status(500).json({ error: 'Failed to start authorization' });
  }
});

/**
 * GET /api/google-oauth/callback
 * OAuth callback - Google redirects here after user authorizes
 */
router.get('/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;

    // Check for OAuth errors
    if (error) {
      console.error('❌ OAuth error:', error);
      // Default to admin dashboard for errors (user can navigate from there)
      return res.redirect(`${process.env.FRONTEND_URL}/admin-dashboard/settings/integrations?oauth_error=${error}`);
    }

    if (!code || !state) {
      console.error('❌ Missing code or state in OAuth callback');
      return res.redirect(`${process.env.FRONTEND_URL}/admin-dashboard/settings/integrations?oauth_error=missing_params`);
    }

    const userId = parseInt(state);

    if (isNaN(userId)) {
      console.error('❌ Invalid user ID in state parameter');
      return res.redirect(`${process.env.FRONTEND_URL}/admin-dashboard/settings/integrations?oauth_error=invalid_state`);
    }

    console.log(`🔄 Processing OAuth callback for user ${userId}`);

    // Exchange code for tokens
    const result = await googleOAuthService.exchangeCodeForTokens(code, userId);

    if (!result.success) {
      console.error('❌ Failed to exchange code:', result.error);
      // Determine redirect path based on user role
      const redirectPath = result.userRole === 'SuperAdmin' || result.userRole === 'Superadmin' 
        ? '/superadmin-dashboard/settings/integrations'
        : '/admin-dashboard/settings/integrations';
      return res.redirect(`${process.env.FRONTEND_URL}${redirectPath}?oauth_error=exchange_failed`);
    }

    console.log(`✅ OAuth successful for user ${userId} (${result.connectedEmail})`);

    // Determine redirect path based on user role
    const redirectPath = result.userRole === 'SuperAdmin' || result.userRole === 'Superadmin'
      ? '/superadmin-dashboard/settings/integrations'
      : '/admin-dashboard/settings/integrations';

    // Redirect back to settings page with success message
    res.redirect(`${process.env.FRONTEND_URL}${redirectPath}?oauth_success=true&email=${encodeURIComponent(result.connectedEmail)}`);
  } catch (error) {
    console.error('❌ Error in OAuth callback:', error);
    res.redirect(`${process.env.FRONTEND_URL}/admin-dashboard/settings/integrations?oauth_error=server_error`);
  }
});

/**
 * POST /api/google-oauth/disconnect
 * Disconnect Google account
 */
router.post('/disconnect', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    console.log(`🔌 User ${userId} disconnecting Google account`);

    const result = await googleOAuthService.disconnectAccount(userId);

    if (!result.success) {
      return res.status(500).json({ error: result.error || 'Failed to disconnect account' });
    }

    console.log(`✅ User ${userId} disconnected successfully`);

    res.json({ 
      success: true, 
      message: 'Google account disconnected successfully' 
    });
  } catch (error) {
    console.error('❌ Error disconnecting account:', error);
    res.status(500).json({ error: 'Failed to disconnect account' });
  }
});

/**
 * GET /api/google-oauth/status
 * Get connection status for current user
 */
router.get('/status', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const status = await googleOAuthService.getConnectionStatus(userId);

    res.json({
      success: true,
      connected: status.connected,
      email: status.email || null,
      lastSync: status.lastSync || null
    });
  } catch (error) {
    console.error('❌ Error getting connection status:', error);
    res.status(500).json({ error: 'Failed to get connection status' });
  }
});

/**
 * GET /api/google-oauth/test
 * Test endpoint to verify OAuth is working (development only)
 */
if (process.env.NODE_ENV !== 'production') {
  router.get('/test', authenticateToken, async (req, res) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ error: 'User not authenticated' });
      }

      const authClient = await googleOAuthService.getAuthenticatedClient(userId);

      if (!authClient) {
        return res.json({
          success: false,
          message: 'No Google account connected'
        });
      }

      res.json({
        success: true,
        message: 'Google account connected',
        email: authClient.email
      });
    } catch (error) {
      console.error('❌ Error testing OAuth:', error);
      res.status(500).json({ error: 'Test failed' });
    }
  });
}

module.exports = router;
