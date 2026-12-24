const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { verifyStaffToken } = require('../middleware/auth');
const { addClient, removeClient } = require('../services/realtimeService');

/**
 * GET /api/realtime/events
 * SSE endpoint — clients subscribe here to receive real-time updates.
 * Auth via ?token= query param (EventSource doesn't support custom headers).
 */
router.get('/events', async (req, res) => {
  // Authenticate via query token
  const token = req.query.token;
  if (!token) return res.status(401).json({ error: 'Token required' });

  let user;
  try {
    user = await verifyStaffToken(token);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Could not check your login' });
  }

  const userId = user.id || user.adminId;
  const role = (user.role || '').toLowerCase();

  // Resolve which accountIds this user can see
  let accountIds = [];
  try {
    if (role === 'superadmin') {
      // SuperAdmin sees all — leave accountIds empty (handled in realtimeService)
    } else {
      const result = await pool.query(
        `SELECT account_id FROM account_users WHERE user_id = $1`,
        [userId]
      );
      accountIds = result.rows.map(r => Number(r.account_id));
    }
  } catch (err) {
    console.error('[SSE] Failed to resolve account IDs:', err.message);
  }

  // SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering
  res.flushHeaders();

  // Send initial ping so client knows connection is live
  res.write(`data: ${JSON.stringify({ type: 'connected', userId, role })}\n\n`);

  const clientId = addClient(res, userId, role, accountIds);

  // Heartbeat every 25s to keep connection alive through proxies
  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(clientId);
  });
});

module.exports = router;
