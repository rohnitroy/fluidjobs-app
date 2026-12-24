const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { Pool } = require('pg');
const { sendEmail } = require('../utils/emailService');
const { buildPasswordResetHtml } = require('../utils/emailTemplates');
const { codeGuessLimiter } = require('../middleware/guessLimiter');
const router = express.Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Send verification code
router.post('/send-code', async (req, res) => {
  try {
    const { email } = req.body;
    
    // Check if user exists
    const userResult = await pool.query('SELECT candidate_id FROM candidates WHERE email = $1', [email]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Email not found' });
    }
    
    // Generate 6-digit code
    const verificationCode = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    
    // Store code in database
    await pool.query(
      'INSERT INTO password_reset_codes (email, code, expires_at) VALUES ($1, $2, $3) ON CONFLICT (email) DO UPDATE SET code = $2, expires_at = $3',
      [email, verificationCode, expiresAt]
    );
    
    // Send email
    await sendEmail('noreply', {
      to: email,
      subject: 'Password Reset Code — Fluid.live',
      html: buildPasswordResetHtml({ userName: 'there', verificationCode })
    });
    
    res.json({ message: 'Verification code sent successfully' });
  } catch (error) {
    console.error('Send code error:', error);
    res.status(500).json({ error: 'Failed to send verification code' });
  }
});

// Verify code
router.post('/verify-code', codeGuessLimiter, async (req, res) => {
  try {
    const { email, code } = req.body;
    
    const result = await pool.query(
      'SELECT * FROM password_reset_codes WHERE email = $1 AND code = $2 AND expires_at > NOW()',
      [email, code]
    );
    
    if (result.rows.length === 0) {
      res.locals.wrongGuess = true;
      return res.status(400).json({ error: 'Invalid or expired code' });
    }
    
    res.json({ message: 'Code verified successfully' });
  } catch (error) {
    console.error('Verify code error:', error);
    res.status(500).json({ error: 'Failed to verify code' });
  }
});

// Reset password
router.post('/reset-password', codeGuessLimiter, async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    
    // Verify code again
    const codeResult = await pool.query(
      'SELECT * FROM password_reset_codes WHERE email = $1 AND code = $2 AND expires_at > NOW()',
      [email, code]
    );
    
    if (codeResult.rows.length === 0) {
      res.locals.wrongGuess = true;
      return res.status(400).json({ error: 'Invalid or expired code' });
    }
    
    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    
    // Update password
    await pool.query('UPDATE candidates SET password_hash = $1 WHERE email = $2', [hashedPassword, email]);
    
    // Delete used code
    await pool.query('DELETE FROM password_reset_codes WHERE email = $1', [email]);
    
    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

module.exports = router;