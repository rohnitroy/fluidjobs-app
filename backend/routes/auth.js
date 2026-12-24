const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { passwordGuessLimiter, codeGuessLimiter } = require('../middleware/guessLimiter');
const { logAudit } = require('../middleware/auditLogger');
const { getUserPermissions } = require('../middleware/permissions');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Rate limiter for login attempts
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 20 : 50, // Increased from 5 to 20 for production
  message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter for signup
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: process.env.NODE_ENV === 'production' ? 3 : 20,
  message: { error: 'Too many registration attempts. Please try again later.' },
});

// Password strength validation
function validatePasswordStrength(password) {
  const minLength = 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  if (password.length < minLength) {
    return { valid: false, message: 'Password must be at least 8 characters long' };
  }
  if (!hasUpperCase) {
    return { valid: false, message: 'Password must contain at least one uppercase letter' };
  }
  if (!hasLowerCase) {
    return { valid: false, message: 'Password must contain at least one lowercase letter' };
  }
  if (!hasNumber) {
    return { valid: false, message: 'Password must contain at least one number' };
  }

  return { valid: true };
}

// Email transporter setup — use Dreamhost SMTP (same as emailService.js)
const { sendEmail } = require('../utils/emailService');
const { buildPasswordResetHtml } = require('../utils/emailTemplates');

// Check username endpoint
router.post('/check-username', async (req, res) => {
  try {
    const { username } = req.body;

    // Check if username (email or phone) exists in candidates table
    const candidateResult = await pool.query(
      'SELECT candidate_id FROM candidates WHERE LOWER(email) = LOWER($1) OR phone_number = $1',
      [username]
    );

    // Also check if email exists in users table (for admin/recruiter accounts)
    const userResult = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [username]
    );

    const exists = candidateResult.rows.length > 0 || userResult.rows.length > 0;

    res.json({ exists });
  } catch (error) {
    console.error('Check username error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Signup endpoint
// Off for now. To turn it back on: set CANDIDATE_SIGNUP=on, and restore the
// /candidate-registration page in App.tsx and its link in LoginSignUpForm.tsx.
router.post('/signup', signupLimiter, async (req, res) => {
  if (process.env.CANDIDATE_SIGNUP !== 'on') {
    return res.status(403).json({ error: 'Candidate registration is currently closed. You can apply from the careers page.' });
  }
  try {
    console.log('📝 Registration request body:', req.body);
    const { username, password, fullName, phone, email, gender, maritalStatus, workStatus, currentCompany, noticePeriod, currentCTC, lastCompany, previousCTC, city, workMode } = req.body;

    // Validate password strength
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ error: passwordValidation.message });
    }

    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT candidate_id FROM candidates WHERE email = $1 OR phone_number = $2',
      [email || username, phone || username]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists with this email or phone' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate candidate ID using new format
    const { generateCandidateId } = require('../utils/candidateIdGenerator');
    const candidateId = await generateCandidateId('Registration');

    // Convert numeric values
    const currentCTCNum = currentCTC ? parseFloat(currentCTC) : null;
    const previousCTCNum = previousCTC ? parseFloat(previousCTC) : null;

    console.log('💾 Inserting candidate with ID:', candidateId);

    // Insert new candidate
    const newCandidate = await pool.query(
      `INSERT INTO candidates (
        candidate_id, full_name, email, phone_number, gender, marital_status,
        current_company, notice_period, current_ctc,
        last_company, previous_ctc, city, work_mode, work_status, password_hash
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
      ) RETURNING candidate_id, full_name, email`,
      [
        candidateId, fullName, email || username, phone || username, gender, maritalStatus,
        currentCompany, noticePeriod, currentCTCNum,
        lastCompany, previousCTCNum, city, workMode, workStatus, hashedPassword
      ]
    );

    const user = newCandidate.rows[0];

    // Generate JWT token
    const token = jwt.sign(
      {
        candidateId: user.candidate_id,
        email: user.email,
        name: user.full_name,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    await logAudit(user.candidate_id, user.full_name, 'SIGNUP', `New candidate registered: ${user.email}`, 'candidate', user.candidate_id, req);

    res.json({
      user: {
        id: user.candidate_id,
        email: user.email,
        name: user.full_name,
        role: 'Candidate'
      },
      token
    });
  } catch (error) {
    console.error('❌ Signup error:', error.message);
    console.error('❌ Full error:', error);
    res.status(500).json({ error: 'Registration failed: ' + error.message });
  }
});

// Admin check endpoint
router.post('/admin/check', async (req, res) => {
  try {
    const { email } = req.body;

    const result = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    res.json({ exists: result.rows.length > 0 });
  } catch (error) {
    console.error('Admin check error:', error);
    res.status(500).json({ error: 'Check failed' });
  }
});

// Admin login endpoint
router.post('/admin/login', loginLimiter, passwordGuessLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check admin table — needs a password set
    const result = await pool.query(
      'SELECT id, email, name, role, password_hash, is_active FROM users WHERE LOWER(email) = LOWER($1) AND password_hash IS NOT NULL',
      [email]
    );

    if (result.rows.length === 0) {
      try { await logAudit(null, email, 'LOGIN_FAILED', `Failed admin login attempt for ${email}`, null, null, req); } catch (_) {}
      return res.status(401).json({ error: 'Invalid credentials or account is inactive' });
    }

    const admin = result.rows[0];

    // Deleted staff, and invited staff who haven't accepted yet, can't log in
    if (admin.is_active === false) {
      try { await logAudit(admin.id, admin.name, 'LOGIN_FAILED', `Inactive account tried to log in: ${email}`, 'user', admin.id, req); } catch (_) {}
      return res.status(401).json({ error: 'Invalid credentials or account is inactive' });
    }

    // Verify password
    if (!admin.password_hash) {
      return res.status(401).json({ error: 'Account not properly configured. Please contact support.' });
    }

    const isValidPassword = await bcrypt.compare(password, admin.password_hash);
    if (!isValidPassword) {
      res.locals.wrongGuess = true;
      try { await logAudit(admin.id, admin.name, 'LOGIN_FAILED', `Failed admin login attempt for ${email}`, 'user', admin.id, req); } catch (_) {}
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Generate JWT token
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('FATAL: JWT_SECRET is not set in environment variables.');
      return res.status(500).json({ error: 'Server configuration error' });
    }
    const token = jwt.sign(
      {
        adminId: admin.id,
        id: admin.id,  // Add this for compatibility
        email: admin.email,
        name: admin.name,
        role: admin.role || 'Admin'
      },
      jwtSecret,
      { expiresIn: '7d' }
    );

    await logAudit(admin.id, admin.name, 'LOGIN', `Admin logged in: ${admin.email}`, 'user', admin.id, req);

    res.json({
      user: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role || 'Admin',
        profile_picture: admin.profile_picture || null
      },
      token
    });
  } catch (error) {
    console.error('Admin login error:', error.message, error.stack);
    res.status(500).json({ error: 'Login failed', detail: process.env.NODE_ENV !== 'production' ? error.message : undefined });
  }
});

// Login endpoint
router.post('/login', loginLimiter, passwordGuessLimiter, async (req, res) => {
  try {
    const { email, password, role } = req.body;

    // Check candidates table for both email and phone (case-insensitive email)
    const result = await pool.query(
      'SELECT candidate_id, full_name, email, password_hash, role FROM candidates WHERE LOWER(email) = LOWER($1) OR phone_number = $1',
      [email]
    );

    if (result.rows.length === 0) {
      await logAudit(null, email, 'LOGIN_FAILED', `Failed candidate login attempt for ${email}`, null, null, req);
      return res.status(401).json({ error: 'That email doesn\'t look right. Please check and try again.' });
    }

    const user = result.rows[0];

    // Verify password
    if (!user.password_hash) {
      return res.status(401).json({ error: 'Account not properly configured. Please contact support.' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      res.locals.wrongGuess = true;
      await logAudit(user.candidate_id, user.full_name, 'LOGIN_FAILED', `Failed candidate login attempt for ${email}`, 'candidate', user.candidate_id, req);
      return res.status(401).json({ error: 'Invalid password. Please check your credentials and try again.' });
    }

    const token = jwt.sign(
      {
        candidateId: user.candidate_id,
        email: user.email,
        name: user.full_name,
        role: user.role || 'Candidate'
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    await logAudit(user.candidate_id, user.full_name, 'LOGIN', `Candidate logged in: ${user.email}`, 'candidate', user.candidate_id, req);

    res.json({
      user: {
        id: user.candidate_id,
        email: user.email,
        name: user.full_name,
        role: user.role || 'Candidate'
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Social login is disabled. Old links and cached pages go back to the login page.
router.get(['/google', '/google/callback', '/linkedin', '/linkedin/callback'], (req, res) => {
  res.redirect(`${process.env.FRONTEND_URL}/login`);
});

// Logout route
router.post('/logout', authenticateToken, (req, res) => {
  const user = req.user || { email: 'Unknown' };
  logAudit(user.id || null, user.name || user.email, 'LOGOUT', `User logged out: ${user.email}`, null, null, req);

  req.logout((err) => {
    if (err) {
      return res.status(500).json({ error: 'Logout failed' });
    }
    res.json({ message: 'Logged out successfully' });
  });
});

// Get current user
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT candidate_id, full_name, email, phone_number, location FROM candidates WHERE candidate_id = $1',
      [req.user.candidateId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Forgot password endpoint
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    // Check if user exists in users table (Admin/HR/Sales)
    let user;

    const companyUserResult = await pool.query(
      'SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    if (companyUserResult.rows.length > 0) {
      user = { ...companyUserResult.rows[0], full_name: companyUserResult.rows[0].name };
    } else {
      const candidateResult = await pool.query(
        'SELECT candidate_id, full_name, email FROM candidates WHERE LOWER(email) = LOWER($1)',
        [email]
      );
      if (candidateResult.rows.length === 0) {
        return res.status(404).json({ error: 'No account found with this email address' });
      }
      user = candidateResult.rows[0];
    }

    // Generate 6-digit verification code
    const verificationCode = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await pool.query(
      'INSERT INTO password_reset_codes (email, code, expires_at) VALUES ($1, $2, $3) ON CONFLICT (email) DO UPDATE SET code = $2, expires_at = $3, created_at = CURRENT_TIMESTAMP',
      [email, verificationCode, expiresAt]
    );

    // Send via Dreamhost SMTP (noreply@fluidjobs.ai)
    const emailResult = await sendEmail({
      to: email,
      subject: 'Password Reset Code — Fluid.live',
      html: buildPasswordResetHtml({ userName: user.full_name || user.name || 'there', verificationCode })
    });

    if (!emailResult.success) {
      console.error('❌ Failed to send reset email:', emailResult.error);
      // Return 500 only if email completely failed — code is stored so user can retry
      return res.status(500).json({ 
        error: 'Email delivery failed. Please check your email address or try again in a few minutes.',
        detail: emailResult.error
      });
    }

    console.log('✅ Password reset code sent to:', email);
    res.json({ message: 'Verification code sent to your email' });
  } catch (error) {
    console.error('❌ Forgot password error:', error);
    res.status(500).json({ error: 'Failed to send verification code. Please try again.' });
  }
});

// Verify reset code endpoint
router.post('/verify-reset-code', codeGuessLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;

    const result = await pool.query(
      'SELECT * FROM password_reset_codes WHERE email = $1 AND code = $2 AND expires_at > CURRENT_TIMESTAMP',
      [email, code]
    );

    if (result.rows.length === 0) {
      res.locals.wrongGuess = true;
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }

    res.json({ message: 'Code verified successfully' });
  } catch (error) {
    console.error('Verify code error:', error);
    res.status(500).json({ error: 'Failed to verify code' });
  }
});

// Reset password endpoint
router.post('/reset-password', codeGuessLimiter, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    // Validate password strength
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ error: passwordValidation.message });
    }

    // Verify code
    const codeResult = await pool.query(
      'SELECT * FROM password_reset_codes WHERE LOWER(email) = LOWER($1) AND code = $2 AND expires_at > CURRENT_TIMESTAMP',
      [email, code]
    );

    if (codeResult.rows.length === 0) {
      res.locals.wrongGuess = true;
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Check if user is in users table (Admin/HR/Sales) or candidates table
    const companyUserResult = await pool.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    if (companyUserResult.rows.length > 0) {
      // A reset must not reactivate a deleted account
      await pool.query(
        'UPDATE users SET password_hash = $1 WHERE LOWER(email) = LOWER($2)',
        [hashedPassword, email]
      );
    } else {
      // Update password in candidates table
      await pool.query(
        'UPDATE candidates SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE LOWER(email) = LOWER($2)',
        [hashedPassword, email]
      );
    }

    // Delete used verification code
    await pool.query(
      'DELETE FROM password_reset_codes WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    await logAudit(null, email, 'PASSWORD_RESET', `Password reset for: ${email}`, 'user', null, req);

    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// Change password endpoint
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.adminId || req.user.id;
    const userEmail = req.user.email;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'New password must be different from current password' });
    }

    // Validate new password strength
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ error: passwordValidation.message });
    }

    // Check if user is admin or candidate
    let user;
    if (req.user.role === 'Admin' || req.user.role === 'HR' || req.user.role === 'Sales') {
      const result = await pool.query(
        'SELECT id, password_hash FROM users WHERE id = $1',
        [userId]
      );
      user = result.rows[0];
    } else {
      const result = await pool.query(
        'SELECT candidate_id, password_hash FROM candidates WHERE candidate_id = $1',
        [req.user.candidateId]
      );
      user = result.rows[0];
    }

    if (!user || !user.password_hash) {
      return res.status(404).json({ error: 'User not found or password not set' });
    }

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    if (req.user.role === 'Admin' || req.user.role === 'HR' || req.user.role === 'Sales') {
      await pool.query(
        'UPDATE users SET password_hash = $1 WHERE id = $2',
        [hashedPassword, userId]
      );
    } else {
      await pool.query(
        'UPDATE candidates SET password_hash = $1 WHERE candidate_id = $2',
        [hashedPassword, req.user.candidateId]
      );
    }

    await logAudit(userId, userEmail, 'PASSWORD_CHANGED', `Password changed for: ${userEmail}`, 'user', userId, req);

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// Test endpoint to debug token
router.get('/debug-token', authenticateToken, async (req, res) => {
  try {
    console.log('🔍 Debug token - Full user object:', JSON.stringify(req.user, null, 2));
    const userId = req.user.adminId || req.user.id;

    // Check if user exists in users table
    const userCheck = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [userId]);

    // Check account assignments
    const accountCheck = await pool.query('SELECT * FROM account_users WHERE user_id = $1', [userId]);

    res.json({
      tokenPayload: req.user,
      extractedUserId: userId,
      userExists: userCheck.rows.length > 0,
      userDetails: userCheck.rows[0] || null,
      accountAssignments: accountCheck.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get logged-in user's permissions
router.get('/my-permissions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.adminId || req.user.id;
    const userRole = req.user.role;

    if (!userId || !userRole) {
      return res.status(400).json({ error: 'User ID or role not found in token' });
    }

    // Get user permissions (role defaults + custom overrides)
    const permissions = await getUserPermissions(userId, userRole);
    
    // Extract just the permission names where has_permission is true
    const permissionNames = permissions
      .filter(p => p.has_permission)
      .map(p => p.name);

    res.json({ permissions: permissionNames });
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update admin/user profile (name, email, profile picture, password)
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.adminId || req.user.id;
    if (!userId) return res.status(400).json({ error: 'User ID not found' });

    const { name, email, currentPassword, newPassword, profilePicture } = req.body;

    if (!name || !email) return res.status(400).json({ error: 'Name and email are required' });

    // If changing password, verify current password first
    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password required' });
      const userRow = await pool.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
      if (!userRow.rows[0]?.password_hash) return res.status(400).json({ error: 'No password set on this account' });
      const valid = await bcrypt.compare(currentPassword, userRow.rows[0].password_hash);
      if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
      const hashed = await bcrypt.hash(newPassword, 10);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashed, userId]);
    }

    // Update name, email, and optionally profile_picture
    // profile_picture column may not exist — use a safe update
    let updatedUser;
    try {
      const r = await pool.query(
        'UPDATE users SET name = $1, email = $2, profile_picture = $3 WHERE id = $4 RETURNING id, name, email, role, profile_picture',
        [name, email, profilePicture || null, userId]
      );
      updatedUser = r.rows[0];
    } catch (colErr) {
      // profile_picture column doesn't exist — update without it
      const r = await pool.query(
        'UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING id, name, email, role',
        [name, email, userId]
      );
      updatedUser = r.rows[0];
    }

    await logAudit(userId, name, 'PROFILE_UPDATED', `Profile updated for: ${email}`, 'user', userId, req);

    res.json({ success: true, message: 'Profile updated successfully', user: updatedUser });
  } catch (error) {
    console.error('Profile update error:', error.message);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Get logged-in user's assigned accounts
router.get('/my-accounts', authenticateToken, async (req, res) => {
  try {
    console.log('🔍 My-accounts request - Full token payload:', JSON.stringify(req.user));
    console.log('🔍 req.user.adminId:', req.user.adminId);
    console.log('🔍 req.user.id:', req.user.id);

    const userId = req.user.adminId || req.user.id;
    console.log('🔍 Extracted userId:', userId);

    if (!userId) {
      console.error('❌ No userId found in token');
      return res.status(400).json({ error: 'User ID not found in token' });
    }

    // First check if user exists in users table
    const userCheck = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [userId]);
    console.log('🔍 User check result:', userCheck.rows);

    if (userCheck.rows.length === 0) {
      console.error('❌ User not found in users table');
      return res.status(404).json({ error: 'User not found' });
    }

    const result = await pool.query(`
      SELECT 
        a.account_id,
        a.account_name,
        a.created_at,
        a.status,
        a.locations,
        a.last_activity_at,
        COUNT(DISTINCT CASE WHEN j.status = 'Published' THEN j.id END) as active_jobs,
        COUNT(DISTINCT CASE WHEN j.status = 'Closed' THEN j.id END) as completed_jobs,
        COUNT(DISTINCT au2.user_id) as assigned_users
      FROM account_users au
      JOIN accounts a ON au.account_id = a.account_id
      LEFT JOIN jobs_enhanced j ON j.account_id = a.account_id
      LEFT JOIN account_users au2 ON au2.account_id = a.account_id
      WHERE au.user_id = $1
        AND a.is_active = true
        AND a.status = 'Active'
      GROUP BY a.account_id, a.account_name, a.created_at, a.status, a.locations, a.last_activity_at
      ORDER BY a.account_name
    `, [userId]);

    console.log('✅ Found accounts:', result.rows.length);
    console.log('📋 Accounts data:', result.rows);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching user accounts:', error);
    res.status(500).json({ error: error.message });
  }
});

// Validate an invite token
router.get('/validate-invite/:token', async (req, res) => {
  try {
    const { token } = req.params;

    const tokenResult = await pool.query(
      'SELECT email, role, expires_at, used FROM user_invites WHERE token = $1',
      [token]
    );

    if (tokenResult.rows.length === 0) {
      return res.status(404).json({ valid: false, message: 'Invalid or expired invitation link.' });
    }

    const invite = tokenResult.rows[0];

    if (invite.used) {
      return res.status(400).json({ valid: false, message: 'This invitation has already been used.' });
    }

    if (new Date() > new Date(invite.expires_at)) {
      return res.status(400).json({ valid: false, message: 'This invitation has expired. Please ask your administrator to send a new one.' });
    }

    res.json({ valid: true, email: invite.email, role: invite.role });
  } catch (error) {
    console.error('Error validating invite token:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Set password for invited user
router.post('/accept-invite', async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({ error: 'Token and password are required' });
    }

    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ error: passwordValidation.message });
    }

    // Validate token and get user email
    const tokenResult = await pool.query(
      'SELECT email, role, expires_at, used FROM user_invites WHERE token = $1',
      [token]
    );

    if (tokenResult.rows.length === 0 || tokenResult.rows[0].used || new Date() > new Date(tokenResult.rows[0].expires_at)) {
      return res.status(400).json({ error: 'Invalid or expired invitation link' });
    }

    const invite = tokenResult.rows[0];

    // Hash new password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Update user record — case-insensitive email match
    const userResult = await pool.query(
      'UPDATE users SET password_hash = $1, is_active = true WHERE LOWER(email) = LOWER($2) RETURNING id, name, role, email',
      [hashedPassword, invite.email]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User account not found' });
    }

    // Mark token as used
    await pool.query(
      'UPDATE user_invites SET used = TRUE WHERE token = $1',
      [token]
    );

    const user = userResult.rows[0];
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) return res.status(500).json({ error: 'Server configuration error' });
    const jwtToken = jwt.sign(
      { id: user.id, adminId: user.id, name: user.name, email: user.email || invite.email, role: user.role },
      jwtSecret,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Password set successfully',
      token: jwtToken,
      user: {
        id: user.id,
        name: user.name,
        email: invite.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error('Error accepting invite:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get users assigned to a specific account (used by job creation form for team/recruiter selection)
router.get('/account-users/:accountId', authenticateToken, async (req, res) => {
  try {
    const { accountId } = req.params;
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.role
       FROM account_users au
       JOIN users u ON au.user_id = u.id
       WHERE au.account_id = $1
       ORDER BY u.name ASC`,
      [accountId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching account users:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/auth/me — return current user with latest profile_picture
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.adminId;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });

    const result = await pool.query(
      'SELECT id, name, email, role, profile_picture FROM users WHERE id = $1',
      [userId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const u = result.rows[0];
    res.json({ id: u.id, name: u.name, email: u.email, role: u.role, profile_picture: u.profile_picture || null });
  } catch (error) {
    console.error('Error in /me:', error.message);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
module.exports.authenticateToken = authenticateToken;