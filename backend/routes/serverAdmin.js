const express = require('express');
const { exec } = require('child_process');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// POST /api/server-admin/reload-nginx
// SuperAdmin only — reloads Nginx to pick up renewed SSL certificates
router.post('/reload-nginx', authenticateToken, async (req, res) => {
    try {
        const userRole = (req.user?.role || '').toLowerCase();
        if (userRole !== 'superadmin') {
            return res.status(403).json({ success: false, error: 'SuperAdmin only' });
        }

        exec('sudo nginx -s reload', (error, stdout, stderr) => {
            if (error) {
                console.error('[reload-nginx] Error:', error.message);
                return res.status(500).json({ 
                    success: false, 
                    error: error.message,
                    hint: 'Ensure the backend process user has sudo nginx -s reload permission (NOPASSWD in sudoers)'
                });
            }
            console.log('[reload-nginx] Nginx reloaded successfully');
            res.json({ success: true, message: 'Nginx reloaded — new SSL certificate is now active' });
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// GET /api/server-admin/cert-status
// Check current SSL certificate expiry
router.get('/cert-status', authenticateToken, async (req, res) => {
    try {
        const userRole = (req.user?.role || '').toLowerCase();
        if (userRole !== 'superadmin') {
            return res.status(403).json({ success: false, error: 'SuperAdmin only' });
        }

        exec(
            'sudo openssl x509 -in /etc/letsencrypt/live/s3.fluidjobs.ai/fullchain.pem -noout -dates 2>/dev/null',
            (error, stdout, stderr) => {
                if (error) {
                    return res.json({ success: false, error: 'Could not read cert', raw: error.message });
                }
                res.json({ success: true, certInfo: stdout.trim() });
            }
        );
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
