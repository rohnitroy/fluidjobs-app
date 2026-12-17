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
 * Calendar/Gmail connect callback (state = numeric userId).
 * Google login is disabled, so any other state is sent back to the login page.
 */
router.get('/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      console.error('❌ OAuth error:', error);
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=${error}`);
    }

    if (!code) {
      console.error('❌ Missing code in OAuth callback');
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=missing_code`);
    }

    // Determine flow: if state is a numeric userId → calendar/gmail connect flow
    const userId = state ? parseInt(state) : NaN;
    const isCalendarFlow = !isNaN(userId) && state && /^\d+$/.test(state.toString());

    if (isCalendarFlow) {
      // ── Calendar/Gmail connect flow ──────────────────────────────────────
      console.log(`🔄 Processing calendar OAuth callback for user ${userId}`);
      const result = await googleOAuthService.exchangeCodeForTokens(code, userId);

      if (!result.success) {
        console.error('❌ Failed to exchange code:', result.error);
        const redirectPath = result.userRole === 'SuperAdmin' || result.userRole === 'Superadmin'
          ? '/superadmin-dashboard/settings/integrations'
          : '/admin-dashboard/settings/integrations';
        return res.redirect(`${process.env.FRONTEND_URL}${redirectPath}?oauth_error=exchange_failed`);
      }

      console.log(`✅ Calendar OAuth successful for user ${userId} (${result.connectedEmail})`);
      const redirectPath = result.userRole === 'SuperAdmin' || result.userRole === 'Superadmin'
        ? '/superadmin-dashboard/settings/integrations'
        : '/admin-dashboard/settings/integrations';
      return res.redirect(`${process.env.FRONTEND_URL}${redirectPath}?oauth_success=true&email=${encodeURIComponent(result.connectedEmail)}`);
    }

    // Not a calendar/Gmail connection: Google login is disabled
    return res.redirect(`${process.env.FRONTEND_URL}/login`);
  } catch (error) {
    console.error('❌ Error in OAuth callback:', error);
    res.redirect(`${process.env.FRONTEND_URL}/login?error=auth_failed`);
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
      lastSync: status.lastSync || null,
      profilePhoto: status.profilePhoto || null,
      name: status.name || null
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
