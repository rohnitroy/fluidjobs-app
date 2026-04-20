const { google } = require('googleapis');
const pool = require('../config/database');
const { encrypt, decrypt } = require('../utils/encryption');

// OAuth2 configuration
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.profile', // For profile picture
  'https://www.googleapis.com/auth/userinfo.email' // For email
];

const REDIRECT_URI = process.env.GOOGLE_OAUTH_REDIRECT_URI || `${process.env.BACKEND_URL}/api/google-oauth/callback`;

class GoogleOAuthService {
  constructor() {
    this.oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      REDIRECT_URI
    );
  }

  /**
   * Generate OAuth authorization URL
   * @param {number} userId - User ID to associate with OAuth flow
   * @returns {string} - Authorization URL
   */
  getAuthorizationUrl(userId) {
    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: 'offline', // Get refresh token
      scope: SCOPES,
      state: userId.toString(), // Pass user ID in state parameter
      prompt: 'consent' // Force consent screen to get refresh token
    });

    console.log(`🔐 Generated OAuth URL for user ${userId}`);
    return authUrl;
  }

  /**
   * Exchange authorization code for tokens
   * @param {string} code - Authorization code from OAuth callback
   * @param {number} userId - User ID
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async exchangeCodeForTokens(code, userId) {
    try {
      console.log(`🔄 Exchanging code for tokens (user ${userId})...`);

      // Exchange code for tokens
      const { tokens } = await this.oauth2Client.getToken(code);
      
      if (!tokens.access_token || !tokens.refresh_token) {
        throw new Error('Missing access_token or refresh_token');
      }

      // Get user's email and profile picture from Google
      this.oauth2Client.setCredentials(tokens);
      const oauth2 = google.oauth2({ version: 'v2', auth: this.oauth2Client });
      const { data } = await oauth2.userinfo.get();
      const connectedEmail = data.email;
      const profilePicture = data.picture; // Get profile picture URL

      console.log(`✅ Got tokens for ${connectedEmail}`);

      // Encrypt tokens
      const encryptedAccessToken = encrypt(tokens.access_token);
      const encryptedRefreshToken = encrypt(tokens.refresh_token);

      // Calculate token expiry — tokens.expiry_date is a ms timestamp from Google
      const expiryDate = tokens.expiry_date
        ? new Date(tokens.expiry_date)
        : new Date(Date.now() + 3600 * 1000);

      // Store in database
      await pool.query(`
        INSERT INTO user_google_tokens (
          user_id,
          encrypted_access_token,
          encrypted_refresh_token,
          token_expiry,
          connected_email,
          scopes,
          last_sync_at
        ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
        ON CONFLICT (user_id) 
        DO UPDATE SET
          encrypted_access_token = EXCLUDED.encrypted_access_token,
          encrypted_refresh_token = EXCLUDED.encrypted_refresh_token,
          token_expiry = EXCLUDED.token_expiry,
          connected_email = EXCLUDED.connected_email,
          scopes = EXCLUDED.scopes,
          last_sync_at = NOW(),
          updated_at = NOW()
      `, [
        userId,
        encryptedAccessToken,
        encryptedRefreshToken,
        expiryDate,
        connectedEmail,
        SCOPES
      ]);

      // Update user's profile picture in users table
      if (profilePicture) {
        await pool.query(`
          UPDATE users 
          SET profile_picture = $1 
          WHERE id = $2
        `, [profilePicture, userId]);
        console.log(`✅ Updated profile picture for user ${userId}`);
      }

      // Get user role for redirect
      const userResult = await pool.query(`SELECT role FROM users WHERE id = $1`, [userId]);
      const userRole = userResult.rows[0]?.role || 'Admin';

      console.log(`✅ Tokens saved for user ${userId} (${connectedEmail})`);

      return { success: true, connectedEmail, profilePicture, userRole };
    } catch (error) {
      console.error('❌ Error exchanging code for tokens:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to exchange authorization code' 
      };
    }
  }

  /**
   * Get OAuth client with valid tokens for a user
   * @param {number} userId - User ID
   * @returns {Promise<{client: OAuth2Client, email: string} | null>}
   */
  async getAuthenticatedClient(userId) {
    try {
      // Get tokens from database
      const result = await pool.query(`
        SELECT 
          encrypted_access_token,
          encrypted_refresh_token,
          token_expiry,
          connected_email
        FROM user_google_tokens
        WHERE user_id = $1
      `, [userId]);

      if (result.rows.length === 0) {
        console.log(`⚠️  No OAuth tokens found for user ${userId}`);
        return null;
      }

      const tokenData = result.rows[0];

      // Decrypt tokens
      const accessToken = decrypt(tokenData.encrypted_access_token);
      const refreshToken = decrypt(tokenData.encrypted_refresh_token);

      // Create OAuth client
      const client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        REDIRECT_URI
      );

      client.setCredentials({
        access_token: accessToken,
        refresh_token: refreshToken,
        expiry_date: new Date(tokenData.token_expiry).getTime()
      });

      // Check if token is expired and refresh if needed
      const now = new Date();
      const expiry = new Date(tokenData.token_expiry);

      if (now >= expiry) {
        console.log(`🔄 Token expired for user ${userId}, refreshing...`);
        await this.refreshToken(userId, client);
      }

      return {
        client,
        email: tokenData.connected_email
      };
    } catch (error) {
      console.error(`❌ Error getting authenticated client for user ${userId}:`, error);
      return null;
    }
  }

  /**
   * Refresh expired OAuth token
   * @param {number} userId - User ID
   * @param {OAuth2Client} client - OAuth client with refresh token
   * @returns {Promise<boolean>}
   */
  async refreshToken(userId, client) {
    try {
      // Refresh the token
      const { credentials } = await client.refreshAccessToken();

      if (!credentials.access_token) {
        throw new Error('Failed to refresh access token');
      }

      // Encrypt new access token
      const encryptedAccessToken = encrypt(credentials.access_token);

      // Calculate new expiry — credentials.expiry_date is already a ms timestamp
      const expiryDate = credentials.expiry_date
        ? new Date(credentials.expiry_date)
        : new Date(Date.now() + 3600 * 1000);

      // Update in database
      await pool.query(`
        UPDATE user_google_tokens
        SET 
          encrypted_access_token = $1,
          token_expiry = $2,
          last_sync_at = NOW(),
          updated_at = NOW()
        WHERE user_id = $3
      `, [encryptedAccessToken, expiryDate, userId]);

      console.log(`✅ Token refreshed for user ${userId}`);
      return true;
    } catch (error) {
      console.error(`❌ Error refreshing token for user ${userId}:`, error);
      return false;
    }
  }

  /**
   * Disconnect Google account for a user
   * @param {number} userId - User ID
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async disconnectAccount(userId) {
    try {
      // Get tokens to revoke
      const authClient = await this.getAuthenticatedClient(userId);

      if (authClient) {
        try {
          // Revoke token with Google
          await authClient.client.revokeCredentials();
          console.log(`✅ Revoked Google credentials for user ${userId}`);
        } catch (revokeError) {
          console.warn(`⚠️  Could not revoke credentials with Google:`, revokeError.message);
          // Continue anyway to delete from database
        }
      }

      // Delete from database
      await pool.query('DELETE FROM user_google_tokens WHERE user_id = $1', [userId]);

      console.log(`✅ Disconnected Google account for user ${userId}`);
      return { success: true };
    } catch (error) {
      console.error(`❌ Error disconnecting account for user ${userId}:`, error);
      return { 
        success: false, 
        error: error.message || 'Failed to disconnect account' 
      };
    }
  }

  /**
   * Get connection status for a user
   * @param {number} userId - User ID
   * @returns {Promise<{connected: boolean, email?: string, lastSync?: Date}>}
   */
  async getConnectionStatus(userId) {
    try {
      const result = await pool.query(`
        SELECT 
          ugt.connected_email,
          ugt.last_sync_at,
          ugt.token_expiry,
          u.profile_picture,
          u.name
        FROM user_google_tokens ugt
        LEFT JOIN users u ON u.id = ugt.user_id
        WHERE ugt.user_id = $1
      `, [userId]);

      if (result.rows.length === 0) {
        return { connected: false };
      }

      const data = result.rows[0];
      return {
        connected: true,
        email: data.connected_email,
        lastSync: data.last_sync_at,
        tokenExpiry: data.token_expiry,
        profilePhoto: data.profile_picture || null,
        name: data.name || null
      };
    } catch (error) {
      console.error(`❌ Error getting connection status for user ${userId}:`, error);
      return { connected: false };
    }
  }

  /**
   * Check if user has connected Google account
   * @param {number} userId - User ID
   * @returns {Promise<boolean>}
   */
  async hasConnectedAccount(userId) {
    try {
      const result = await pool.query(
        'SELECT 1 FROM user_google_tokens WHERE user_id = $1',
        [userId]
      );
      return result.rows.length > 0;
    } catch (error) {
      console.error(`❌ Error checking connection for user ${userId}:`, error);
      return false;
    }
  }
}

module.exports = new GoogleOAuthService();
