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

// POST /api/server-admin/test-email
// SuperAdmin only — test SMTP email sending from production
router.post('/test-email', authenticateToken, async (req, res) => {
    try {
        const userRole = (req.user?.role || '').toLowerCase();
        if (userRole !== 'superadmin') {
            return res.status(403).json({ success: false, error: 'SuperAdmin only' });
        }

        const { to } = req.body;
        if (!to) return res.status(400).json({ error: 'to email required' });

        const nodemailer = require('nodemailer');
        const user = process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai';
        const pass = process.env.EMAIL_NOREPLY_PASS;

        if (!pass) {
            return res.json({ success: false, error: 'EMAIL_NOREPLY_PASS not set in environment' });
        }

        const t = nodemailer.createTransport({
            host: 'smtp.dreamhost.com',
            port: 587,
            secure: false,
            auth: { user, pass },
            tls: { rejectUnauthorized: false },
            connectionTimeout: 20000
        });

        // Verify first
        const verifyResult = await new Promise((resolve) => {
            t.verify((err) => resolve(err ? { ok: false, err: err.message } : { ok: true }));
        });

        if (!verifyResult.ok) {
            return res.json({ success: false, stage: 'verify', error: verifyResult.err, user });
        }

        // Send test email
        const info = await t.sendMail({
            from: `"Fluid.live Test" <${user}>`,
            to,
            subject: 'SMTP Test from Render — Fluid.live',
            text: 'If you receive this, SMTP is working correctly from Render production server.'
        });

        t.close();
        res.json({ success: true, messageId: info.messageId, user });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
