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
 * Unified OAuth callback — handles both:
 *   1. Login flow (state = 'login' or non-numeric) — via Passport.js
 *   2. Calendar/Gmail connect flow (state = numeric userId)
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

    // ── Login flow — exchange code manually and look up user ─────────────
    console.log('🔄 Processing login OAuth callback');
    const { google } = require('googleapis');
    const jwt = require('jsonwebtoken');
    const pool = require('../config/database');

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_OAUTH_REDIRECT_URI || `${process.env.BACKEND_URL}/api/google-oauth/callback`
    );

    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();
    const email = data.email;
    const name = data.name || data.email;

    console.log('🔍 Google login - Email:', email);

    // Check users table first (internal users)
    const adminResult = await pool.query(
      'SELECT id, email, name, role, profile_picture FROM users WHERE LOWER(email) = LOWER($1) AND (is_active = true OR is_active IS NULL)',
      [email]
    );

    const googleProfilePicture = data.picture || null;

    let userPayload;
    if (adminResult.rows.length > 0) {
      const u = adminResult.rows[0];
      console.log('✅ Internal user found:', u.id, 'role:', u.role);

      // Store Google profile picture if user doesn't have one yet
      const picToUse = u.profile_picture || googleProfilePicture;
      if (googleProfilePicture && !u.profile_picture) {
        await pool.query('UPDATE users SET profile_picture = $1 WHERE id = $2', [googleProfilePicture, u.id]).catch(() => {});
      }

      userPayload = { id: u.id, candidateId: u.id, email: u.email, name: u.name || name, role: u.role, profile_picture: picToUse };
    } else {
      // Check candidates table
      const candidateResult = await pool.query(
        'SELECT * FROM candidates WHERE LOWER(email) = LOWER($1)',
        [email]
      );

      if (candidateResult.rows.length > 0) {
        const c = candidateResult.rows[0];
        console.log('✅ Candidate found:', c.candidate_id);
        userPayload = { id: c.candidate_id, candidateId: c.candidate_id, email: c.email, name: c.full_name || name, role: 'Candidate' };
      } else {
        // Create new candidate
        const timestamp = Date.now().toString().slice(-8);
        const random = Math.floor(Math.random() * 100).toString().padStart(2, '0');
        const candidateId = `FLC${timestamp}${random}`;
        const newC = await pool.query(
          `INSERT INTO candidates (candidate_id, full_name, email, phone_number, gender, marital_status, work_status, current_company, notice_period, current_ctc, last_company, previous_ctc, city, work_mode, created_at, updated_at)
           VALUES ($1, $2, $3, '', '', '', '', '', '', NULL, '', NULL, '', '', NOW(), NOW()) RETURNING *`,
          [candidateId, name, email]
        );
        console.log('✅ New candidate created:', candidateId);
        userPayload = { id: candidateId, candidateId, email, name, role: 'Candidate' };
      }
    }

    const token = jwt.sign(userPayload, process.env.JWT_SECRET, { expiresIn: '7d' });
    const internalRoles = ['SuperAdmin', 'Admin', 'HR', 'Sales', 'Recruiter', 'Interviewer'];
    const redirectRole = internalRoles.includes(userPayload.role) ? userPayload.role : 'Candidate';
    const redirectUrl = `${process.env.FRONTEND_URL}/auth/callback?token=${encodeURIComponent(token)}&role=${redirectRole}`;

    console.log('🔄 Redirecting to:', redirectUrl);
    res.redirect(redirectUrl);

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
