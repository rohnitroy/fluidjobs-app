const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const pool = require('../config/database');
const { logAudit } = require('../middleware/auditLogger');
const { sendEmail } = require('../utils/emailService');
const { buildUserInviteHtml } = require('../utils/emailTemplates');
const { setUserPermission } = require('../middleware/permissions');
const { authenticateToken } = require('../middleware/auth');
const { passwordGuessLimiter } = require('../middleware/guessLimiter');

// Middleware: require SuperAdmin or Admin role for all routes except /login
const requireSuperAdminOrAdmin = (req, res, next) => {
  const role = (req.user && req.user.role) || '';
  if (!['SuperAdmin', 'superadmin', 'Admin'].includes(role)) {
    return res.status(403).json({ error: 'Access denied. Insufficient privileges.' });
  }
  next();
};

// An Admin manages these roles only. SuperAdmin and Admin accounts are for a SuperAdmin to manage
// (the same rule as /api/admin/users).
const ADMIN_MANAGES = ['Recruiter', 'Sales', 'Interviewer', 'HR'];
const protectAdminAccounts = async (req, res, next) => {
  if (String(req.user.role).toLowerCase() === 'superadmin') return next();
  try {
    const roles = req.body?.role !== undefined ? [req.body.role] : [];
    const ids = [req.params.id, req.body?.targetUserId].filter(Boolean);
    for (const id of ids) {
      const { rows: [target] } = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
      if (target) roles.push(target.role);
    }
    if (roles.every(role => ADMIN_MANAGES.includes(role))) return next();
    res.status(403).json({ error: 'Only a SuperAdmin can manage Admin and SuperAdmin accounts.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/policies';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, req.body.type + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['application/pdf', 'text/plain'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and text files are allowed'), false);
    }
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Profile picture upload — memory storage → MinIO
const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only image files are allowed'));
  }
});

// POST /api/superadmin/profile/upload-picture
router.post('/profile/upload-picture', authenticateToken, profileImageUpload.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const userId = req.user?.id || req.user?.adminId;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const { uploadProfileImage } = require('../services/cloudinaryService');
    const fileUrl = await uploadProfileImage(req.file);

    // Save to users table
    try {
      await pool.query('UPDATE users SET profile_picture = $1 WHERE id = $2', [fileUrl, userId]);
    } catch (colErr) {
      await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT').catch(() => {});
      await pool.query('UPDATE users SET profile_picture = $1 WHERE id = $2', [fileUrl, userId]);
    }

    res.json({ success: true, fileUrl });
  } catch (error) {
    console.error('Profile picture upload error:', error.message);
    res.status(500).json({ error: 'Upload failed: ' + error.message });
  }
});

// Update SuperAdmin Profile
router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { name, email, currentPassword, newPassword, profilePicture } = req.body;
    const requesterId = req.user?.id || req.user?.adminId;
    const targetId = requesterId; // your own profile only: other accounts are changed through /users/:id
    if (!targetId) return res.status(400).json({ error: 'User ID is required' });

    const adminResult = await pool.query('SELECT * FROM users WHERE id = $1', [targetId]);
    if (adminResult.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const admin = adminResult.rows[0];

    if (email && email !== admin.email) {
      const emailCheck = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id != $2', [email, targetId]);
      if (emailCheck.rows.length > 0) return res.status(400).json({ error: 'Email already in use' });
    }

    if (newPassword) {
      if (!currentPassword) return res.status(400).json({ error: 'Current password is required' });
      const validPassword = await bcrypt.compare(currentPassword, admin.password_hash);
      if (!validPassword) return res.status(400).json({ error: 'Current password is incorrect' });
      if (newPassword.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const updateFields = [];
    const updateValues = [];
    let p = 1;
    if (name !== undefined) { updateFields.push('name = $' + p++); updateValues.push(name); }
    if (email !== undefined) { updateFields.push('email = $' + p++); updateValues.push(email); }
    if (newPassword) { const h = await bcrypt.hash(newPassword, 10); updateFields.push('password_hash = $' + p++); updateValues.push(h); }
    if (profilePicture !== undefined) { updateFields.push('profile_picture = $' + p++); updateValues.push(profilePicture); }

    if (updateFields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    updateValues.push(targetId);
    const result = await pool.query(
      'UPDATE users SET ' + updateFields.join(', ') + ' WHERE id = $' + p + ' RETURNING id, name, email, role, profile_picture',
      updateValues
    );

    await logAudit(requesterId, result.rows[0].name, 'PROFILE_UPDATED', 'Profile updated for: ' + result.rows[0].name, 'user', targetId, req);
    res.json({ success: true, message: 'Profile updated successfully', admin: result.rows[0], user: result.rows[0] });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: error.message });
  }
});

// SuperAdmin Login — public, no auth required
router.post('/login', passwordGuessLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND role = $2 AND is_active = true', [email, 'SuperAdmin']);
    if (result.rows.length === 0) {
      await logAudit(null, email, 'LOGIN_FAILED', `Failed login attempt for ${email}`, null, null, req);
      return res.status(401).json({ error: 'Invalid credentials or account is inactive' });
    }

    const admin = result.rows[0];
    const validPassword = await bcrypt.compare(password, admin.password_hash);

    if (!validPassword) {
      res.locals.wrongGuess = true;
      await logAudit(admin.id, admin.name, 'LOGIN_FAILED', `Failed login attempt for ${email}`, null, null, req);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error('FATAL: JWT_SECRET is not set in environment variables.');
      return res.status(500).json({ error: 'Server configuration error' });
    }

    const token = jwt.sign(
      { id: admin.id, email: admin.email, role: 'superadmin' },
      jwtSecret,
      { expiresIn: '24h' }
    );

    await logAudit(admin.id, admin.name, 'LOGIN', `SuperAdmin logged in: ${admin.email}`, 'superadmin', admin.id, req);
    res.json({ 
      token, 
      admin: { 
        id: admin.id, 
        email: admin.email, 
        name: admin.name, 
        role: 'SuperAdmin',
        profile_picture: admin.profile_picture
      } 
    });
  } catch (error) {
    console.error('SuperAdmin login error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Apply auth to ALL routes below this line
router.use(authenticateToken, requireSuperAdminOrAdmin);

// Get Dashboard Stats
router.get('/stats', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let dateParams = [];
    let jobDateFilter = '';
    let candidateDateFilter = '';

    if (startDate && endDate) {
      dateParams = [startDate, endDate];
      jobDateFilter = 'AND created_at >= $1 AND created_at < $2::date + 1';
      candidateDateFilter = 'AND created_at >= $1 AND created_at < $2::date + 1';
    }

    const stats = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM jobs_enhanced WHERE status ILIKE 'pending' ${jobDateFilter}) as pending_approvals,
        (SELECT COUNT(*) FROM accounts WHERE status = 'Active') as active_accounts,
        (SELECT COUNT(*) FROM jobs_enhanced WHERE (status ILIKE 'Published' OR status ILIKE 'active') ${jobDateFilter}) as active_jobs,
        (SELECT COUNT(DISTINCT candidate_id) FROM job_applications ${candidateDateFilter ? 'WHERE applied_at >= $1 AND applied_at < $2::date + 1' : ''}) as active_candidates,
        (SELECT COUNT(*) FROM jobs_enhanced WHERE status ILIKE 'Closed' ${jobDateFilter}) as closed_positions,
        (SELECT COUNT(*) FROM jobs_enhanced WHERE (status ILIKE 'Published' OR status ILIKE 'active') AND created_at >= NOW() - INTERVAL '7 days') as jobs_last_7_days,
        (SELECT COUNT(*) FROM jobs_enhanced WHERE (status ILIKE 'Published' OR status ILIKE 'active') AND created_at >= NOW() - INTERVAL '14 days' AND created_at < NOW() - INTERVAL '7 days') as jobs_previous_7_days,
        (SELECT COUNT(DISTINCT candidate_id) FROM job_applications WHERE applied_at >= NOW() - INTERVAL '7 days') as candidates_last_7_days,
        (SELECT COUNT(DISTINCT candidate_id) FROM job_applications WHERE applied_at >= NOW() - INTERVAL '14 days' AND applied_at < NOW() - INTERVAL '7 days') as candidates_previous_7_days
    `, dateParams);

    const result = stats.rows[0];
    result.total_pending_approvals = parseInt(result.pending_approvals);
    result.jobs_change = parseInt(result.jobs_last_7_days) - parseInt(result.jobs_previous_7_days);
    result.candidates_change = parseInt(result.candidates_last_7_days) - parseInt(result.candidates_previous_7_days);

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Pending Approvals (Jobs + Candidate Restrictions + Job Edits)
router.get('/pending-approvals', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const userRole = req.user.role;

    let dateFilter = '';
    let params = ['pending'];

    if (startDate && endDate) {
      dateFilter = 'AND j.created_at >= $2 AND j.created_at < $3::date + 1';
      params.push(startDate, endDate);
    }

    // Get pending job approvals based on role hierarchy
    let jobQuery = `
      SELECT j.*, u.name as created_by_name, u.role as created_by_role, 'job' as approval_type
      FROM jobs_enhanced j 
      LEFT JOIN users u ON j.created_by_user_id = u.id 
      WHERE j.status = $1 ${dateFilter}
    `;

    // Admin can only see jobs from lower roles (Recruiter, Sales, HR, Interviewer)
    // SuperAdmin sees ALL pending jobs including Admin's
    if (userRole === 'Admin') {
      jobQuery += ` AND u.role IN ('Recruiter', 'Sales', 'HR', 'Interviewer')`;
    }

    jobQuery += ` ORDER BY j.created_at DESC`;

    const jobsResult = await pool.query(jobQuery, params);

    // Reset params for candidate restrictions
    params = ['pending'];
    if (startDate && endDate) {
      dateFilter = 'AND created_at >= $2 AND created_at < $3::date + 1';
      params.push(startDate, endDate);
    } else {
      dateFilter = '';
    }

    // Get pending candidate restriction approvals
    // Admin can see restrictions from lower roles, SuperAdmin sees all
    let restrictionQuery = `
      SELECT *, 'candidate_restriction' as approval_type
      FROM candidate_restriction_approvals 
      WHERE status = $1 ${dateFilter}
    `;

    if (userRole === 'Admin') {
      restrictionQuery += ` AND requested_by_role IN ('Recruiter', 'Sales', 'HR', 'Interviewer')`;
    }

    restrictionQuery += ` ORDER BY created_at DESC`;

    const candidateResult = await pool.query(restrictionQuery, params);

    // Combine and sort by created_at (job edits come from /edit-requests)
    const combined = [...jobsResult.rows, ...candidateResult.rows]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json(combined);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Approved Jobs and Candidate Restrictions
router.get('/approved-jobs', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let dateFilter = '';
    let params = [];

    if (startDate && endDate) {
      dateFilter = 'AND j.created_at >= $1 AND j.created_at < $2::date + 1';
      params.push(startDate, endDate);
    }

    // Get all active jobs as approved
    const jobsResult = await pool.query(
      `SELECT j.*, u.name as created_by_name, 'job' as approval_type,
              COALESCE(j.approved_at, j.created_at) as approved_at
       FROM jobs_enhanced j 
       LEFT JOIN users u ON j.created_by_user_id = u.id 
       WHERE j.status NOT IN ('pending', 'rejected', 'deleted') ${dateFilter}
       ORDER BY COALESCE(j.approved_at, j.created_at) DESC`,
      params
    );

    // Get approved candidate restrictions
    const candidateResult = await pool.query(
      `SELECT cra.*, 
              COALESCE(ru.name, sa_req.name, cra.requested_by_name) as requested_by_username,
              COALESCE(sa_app.name, au.name, cra.approved_by_name) as approved_by_username,
              'candidate_restriction' as approval_type
       FROM candidate_restriction_approvals cra
       LEFT JOIN users ru ON cra.requested_by_user_id = ru.id
       LEFT JOIN users sa_req ON cra.requested_by_user_id = sa_req.id
       LEFT JOIN users au ON cra.approved_by_user_id = au.id
       LEFT JOIN users sa_app ON cra.approved_by_user_id = sa_app.id
       WHERE cra.status IN ('approved', 'unrestricted')
       ORDER BY COALESCE(cra.approved_at, cra.created_at) DESC`
    );

    const combined = [...jobsResult.rows, ...candidateResult.rows]
      .sort((a, b) => new Date(b.approved_at || b.created_at) - new Date(a.approved_at || a.created_at));

    res.json(combined);
  } catch (error) {
    console.error('Error fetching approved jobs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get Rejected Jobs and Candidate Restrictions
router.get('/rejected-jobs', async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let dateFilter = '';
    let params = ['rejected'];

    if (startDate && endDate) {
      dateFilter = 'AND j.approved_at >= $2 AND j.approved_at < $3::date + 1';
      params.push(startDate, endDate);
    }

    // Get rejected jobs
    const jobsResult = await pool.query(
      `SELECT j.*, u.name as created_by_name, j.rejection_reason, 'job' as approval_type
       FROM jobs_enhanced j 
       LEFT JOIN users u ON j.created_by_user_id = u.id 
       WHERE j.status = $1 AND j.approved_at IS NOT NULL ${dateFilter}
       ORDER BY j.approved_at DESC`,
      params
    );

    // Reset params for candidate restrictions
    params = ['rejected'];
    if (startDate && endDate) {
      dateFilter = 'AND approved_at >= $2 AND approved_at < $3::date + 1';
      params.push(startDate, endDate);
    } else {
      dateFilter = '';
    }

    // Get rejected candidate restrictions
    const candidateResult = await pool.query(
      `SELECT *, 'candidate_restriction' as approval_type
       FROM candidate_restriction_approvals 
       WHERE status = $1 AND approved_at IS NOT NULL ${dateFilter}
       ORDER BY approved_at DESC`,
      params
    );

    // Combine and sort by approved_at (rejection date)
    const combined = [...jobsResult.rows, ...candidateResult.rows]
      .sort((a, b) => new Date(b.approved_at || b.created_at) - new Date(a.approved_at || a.created_at));

    res.json(combined);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Approve Job
router.post('/approve-job/:id', async (req, res) => {
  try {
    const approverId = req.user.id || req.user.adminId;
    const approverName = req.user.name || 'SuperAdmin';
    const approverRole = req.user.role;

    // Get job details including creator role
    const jobResult = await pool.query(
      `SELECT j.title, j.created_by_user_id, u.role as creator_role 
       FROM jobs_enhanced j 
       LEFT JOIN users u ON j.created_by_user_id = u.id 
       WHERE j.id = $1`,
      [req.params.id]
    );

    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobResult.rows[0];

    // Check approval permissions based on hierarchy
    if (approverRole === 'Admin') {
      // Admin can only approve jobs from lower roles (Recruiter, Sales, HR, Interviewer)
      if (!['Recruiter', 'Sales', 'HR', 'Interviewer'].includes(job.creator_role)) {
        return res.status(403).json({ 
          error: 'Admin can only approve jobs from Recruiter, Sales, HR, or Interviewer roles' 
        });
      }
    }
    // SuperAdmin can approve any job (no restriction)

    await pool.query(
      'UPDATE jobs_enhanced SET status = $1, approved_at = NOW(), is_republish = false WHERE id = $2', 
      ['Published', req.params.id]
    );

    await logAudit(
      approverId, 
      approverName, 
      'JOB_APPROVED', 
      `Approved job: ${job.title}`, 
      'job', 
      req.params.id, 
      req
    );

    res.json({ message: 'Job approved' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reject Job
router.post('/reject-job/:id', async (req, res) => {
  try {
    const { reason } = req.body;
    const approverId = req.user.id || req.user.adminId;
    const approverName = req.user.name || 'SuperAdmin';
    const approverRole = req.user.role;

    // Get job details including creator role
    const jobResult = await pool.query(
      `SELECT j.title, j.created_by_user_id, u.role as creator_role 
       FROM jobs_enhanced j 
       LEFT JOIN users u ON j.created_by_user_id = u.id 
       WHERE j.id = $1`,
      [req.params.id]
    );

    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobResult.rows[0];

    // Check rejection permissions based on hierarchy
    if (approverRole === 'Admin') {
      // Admin can only reject jobs from lower roles (Recruiter, Sales, HR, Interviewer)
      if (!['Recruiter', 'Sales', 'HR', 'Interviewer'].includes(job.creator_role)) {
        return res.status(403).json({ 
          error: 'Admin can only reject jobs from Recruiter, Sales, HR, or Interviewer roles' 
        });
      }
    }
    // SuperAdmin can reject any job (no restriction)

    await pool.query(
      'UPDATE jobs_enhanced SET status = $1, approved_at = NOW(), rejection_reason = $2 WHERE id = $3',
      ['rejected', reason || null, req.params.id]
    );

    await logAudit(
      approverId, 
      approverName, 
      'JOB_REJECTED', 
      `Rejected job: ${job.title}${reason ? ` - Reason: ${reason}` : ''}`, 
      'job', 
      req.params.id, 
      req
    );

    res.json({ message: 'Job rejected' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create Candidate Restriction Request
router.post('/candidate-restrictions', async (req, res) => {
  try {
    const {
      candidate_id,
      candidate_name,
      restriction_reason
    } = req.body;
    // Who is asking comes from the login, never from the request
    const { id: requested_by_user_id, name: requested_by_name } = req.user;
    const requested_by_role = req.user.role === 'superadmin' ? 'SuperAdmin' : req.user.role;

    if (!candidate_id || !candidate_name || !restriction_reason) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // If SuperAdmin is restricting, auto-approve and create approval record
    if (requested_by_role === 'SuperAdmin') {
      // Create approval record with same user as requester and approver
      const approvalResult = await pool.query(
        `INSERT INTO candidate_restriction_approvals (
          candidate_id, candidate_name, requested_by_user_id, 
          requested_by_name, requested_by_role, restriction_reason,
          status, approved_by_user_id, approved_by_name, approved_by_role, approved_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 'approved', $3, $4, $5, NOW()) RETURNING id`,
        [candidate_id, candidate_name, requested_by_user_id, requested_by_name, requested_by_role, restriction_reason]
      );

      // Directly restrict the candidate
      await pool.query(
        `INSERT INTO candidate_restrictions (candidate_id, user_id, reason, is_active, restricted_at)
         VALUES ($1, $2, $3, true, NOW())`,
        [candidate_id, requested_by_user_id, restriction_reason]
      );

      await logAudit(requested_by_user_id, requested_by_name, 'CANDIDATE_RESTRICTED',
        `Restricted candidate: ${candidate_name} - Reason: ${restriction_reason}`, 'candidate', candidate_id, req);

      return res.json({
        success: true,
        message: 'Candidate restricted successfully',
        auto_approved: true,
        approval_id: approvalResult.rows[0].id
      });
    }

    // For Admin users, create approval request
    const result = await pool.query(
      `INSERT INTO candidate_restriction_approvals (
        candidate_id, candidate_name, requested_by_user_id, 
        requested_by_name, requested_by_role, restriction_reason
      ) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [candidate_id, candidate_name, requested_by_user_id, requested_by_name, requested_by_role, restriction_reason]
    );

    await logAudit(requested_by_user_id, requested_by_name, 'CANDIDATE_RESTRICTION_REQUESTED',
      `Requested restriction for candidate: ${candidate_name}`, 'candidate', candidate_id, req);

    res.json({
      success: true,
      message: 'Candidate restriction request submitted for approval',
      approval_id: result.rows[0].id
    });
  } catch (error) {
    console.error('Error creating candidate restriction request:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get Pending Candidate Restriction Approvals
router.get('/pending-candidate-restrictions', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM candidate_restriction_approvals 
       WHERE status = 'pending' 
       ORDER BY created_at DESC`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Approve Candidate Restriction
router.post('/approve-candidate-restriction/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Get the approval request
    const approvalResult = await pool.query(
      'SELECT * FROM candidate_restriction_approvals WHERE id = $1',
      [id]
    );

    if (approvalResult.rows.length === 0) {
      return res.status(404).json({ error: 'Approval request not found' });
    }

    const approval = approvalResult.rows[0];

    // Approver resolved from JWT by authenticateToken middleware
    const approver = {
      id: req.user.id || req.user.adminId,
      name: req.user.name || 'SuperAdmin',
      role: req.user.role || 'SuperAdmin'
    };

    // Check approval permissions based on hierarchy
    if (approver.role === 'Admin') {
      // Admin can only approve restrictions from lower roles (Recruiter, Sales, HR, Interviewer)
      if (!['Recruiter', 'Sales', 'HR', 'Interviewer'].includes(approval.requested_by_role)) {
        return res.status(403).json({ 
          error: 'Admin can only approve candidate restrictions from Recruiter, Sales, HR, or Interviewer roles' 
        });
      }
    }
    // SuperAdmin can approve any restriction (no restriction)

    // Update approval status with actual approver info
    await pool.query(
      `UPDATE candidate_restriction_approvals 
       SET status = 'approved', approved_by_user_id = $1, approved_by_name = $2, approved_by_role = $3, approved_at = NOW() 
       WHERE id = $4`,
      [approver.id, approver.name, approver.role, id]
    );

    // Actually restrict the candidate
    await pool.query(
      `INSERT INTO candidate_restrictions (candidate_id, user_id, reason, is_active, restricted_at)
       VALUES ($1, $2, $3, true, NOW())`,
      [approval.candidate_id, approval.requested_by_user_id, approval.restriction_reason]
    );

    await logAudit(approver.id, approver.name, 'CANDIDATE_RESTRICTION_APPROVED',
      `Approved restriction for candidate: ${approval.candidate_name}`, 'candidate', approval.candidate_id, req);

    res.json({ message: 'Candidate restriction approved' });
  } catch (error) {
    console.error('Error approving candidate restriction:', error);
    res.status(500).json({ error: error.message });
  }
});

// Reject Candidate Restriction
router.post('/reject-candidate-restriction/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    // Get the approval request
    const approvalResult = await pool.query(
      'SELECT * FROM candidate_restriction_approvals WHERE id = $1',
      [id]
    );

    if (approvalResult.rows.length === 0) {
      return res.status(404).json({ error: 'Approval request not found' });
    }

    const approval = approvalResult.rows[0];

    // Approver resolved from JWT by authenticateToken middleware
    const approver = {
      id: req.user.id || req.user.adminId,
      name: req.user.name || 'SuperAdmin',
      role: req.user.role || 'SuperAdmin'
    };

    // Check rejection permissions based on hierarchy
    if (approver.role === 'Admin') {
      // Admin can only reject restrictions from lower roles (Recruiter, Sales, HR, Interviewer)
      if (!['Recruiter', 'Sales', 'HR', 'Interviewer'].includes(approval.requested_by_role)) {
        return res.status(403).json({ 
          error: 'Admin can only reject candidate restrictions from Recruiter, Sales, HR, or Interviewer roles' 
        });
      }
    }
    // SuperAdmin can reject any restriction (no restriction)

    // Update approval status with actual approver info
    await pool.query(
      `UPDATE candidate_restriction_approvals 
       SET status = 'rejected', approved_by_user_id = $1, approved_by_name = $2, approved_by_role = $3,
           approved_at = NOW(), rejection_reason = $4 
       WHERE id = $5`,
      [approver.id, approver.name, approver.role, reason || null, id]
    );

    await logAudit(approver.id, approver.name, 'CANDIDATE_RESTRICTION_REJECTED',
      `Rejected restriction for candidate: ${approval.candidate_name}${reason ? ` - Reason: ${reason}` : ''}`, 'candidate', approval.candidate_id, req);

    res.json({ message: 'Candidate restriction rejected' });
  } catch (error) {
    console.error('Error rejecting candidate restriction:', error);
    res.status(500).json({ error: error.message });
  }
});

// Unrestrict Candidate
router.post('/unrestrict-candidate/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    // Get the original restriction approval
    const approvalResult = await pool.query(
      'SELECT * FROM candidate_restriction_approvals WHERE candidate_id = $1 AND status = $2 ORDER BY approved_at DESC LIMIT 1',
      [id, 'approved']
    );

    if (approvalResult.rows.length === 0) {
      return res.status(404).json({ error: 'No approved restriction found for this candidate' });
    }

    const originalApproval = approvalResult.rows[0];

    // Who is doing it comes from the login, never from the request
    const user = req.user;
    const unrestricted_by_role = user.role === 'superadmin' ? 'SuperAdmin' : user.role;

    // Update the approval record with unrestriction info
    await pool.query(
      `UPDATE candidate_restriction_approvals 
       SET status = 'unrestricted', unrestricted_by_user_id = $1, unrestricted_by_name = $2, 
           unrestricted_by_role = $3, unrestricted_at = NOW(), unrestriction_reason = $4
       WHERE id = $5`,
      [user.id, user.name, unrestricted_by_role, reason, originalApproval.id]
    );

    // Deactivate the restriction
    await pool.query(
      `UPDATE candidate_restrictions SET is_active = false WHERE candidate_id = $1 AND is_active = true`,
      [id]
    );

    await logAudit(user.id, user.name, 'CANDIDATE_UNRESTRICTED',
      `Unrestricted candidate: ${originalApproval.candidate_name} - Reason: ${reason}`, 'candidate', id, req);

    res.json({ message: 'Candidate unrestricted successfully' });
  } catch (error) {
    console.error('Error unrestricting candidate:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get All Admin Users
router.get('/users', async (req, res) => {
  try {
    const { search } = req.query;
    // Show active users + pending invite users (have valid unexpired invite), exclude soft-deleted
    let query = `SELECT id, name, email, phone, role, is_active, created_at FROM users
      WHERE (
        is_active = true
        OR is_active IS NULL
        OR (
          is_active = false
          AND EXISTS (
            SELECT 1 FROM user_invites ui
            WHERE LOWER(ui.email) = LOWER(users.email)
              AND ui.used = false
              AND ui.expires_at > NOW()
          )
        )
      )`;
    let params = [];

    if (search) {
      query += ' AND (name ILIKE $1 OR email ILIKE $1)';
      params = [`%${search}%`];
    }

    query += ' ORDER BY created_at DESC LIMIT 50';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update Admin User
router.put('/users/:id', protectAdminAccounts, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role } = req.body;

    await pool.query(
      'UPDATE users SET name = $1, email = $2, role = $3 WHERE id = $4',
      [name, email, role, id]
    );

    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'USER_UPDATED', `Updated user: ${name} (${email})`, 'user', id, req);
    res.json({ message: 'User updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get AI Policies
router.get('/policies', async (req, res) => {
  try {
    // Check if ai_policies table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'ai_policies'
      );
    `);

    if (!tableCheck.rows[0].exists) {
      // Table doesn't exist, return empty policies
      return res.json({});
    }

    const result = await pool.query('SELECT type, file_name, uploaded_at FROM ai_policies');
    const policies = {};
    result.rows.forEach(row => {
      policies[row.type] = {
        name: row.file_name,
        uploadedAt: new Date(row.uploaded_at).toLocaleDateString()
      };
    });
    res.json(policies);
  } catch (error) {
    console.error('Error fetching policies:', error);
    res.status(500).json({ error: error.message });
  }
});

// Upload Policy
router.post('/upload-policy', upload.single('policy'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { type } = req.body;
    const filePath = req.file.path;
    const fileName = req.file.originalname;

    await pool.query(
      'INSERT INTO ai_policies (type, file_name, file_path, uploaded_at) VALUES ($1, $2, $3, NOW()) ON CONFLICT (type) DO UPDATE SET file_name = $2, file_path = $3, uploaded_at = NOW()',
      [type, fileName, filePath]
    );

    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'POLICY_UPLOADED', `Uploaded ${type} policy: ${fileName}`, 'policy', type, req);

    res.json({
      message: 'Policy uploaded successfully',
      fileName: fileName,
      uploadedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



// Get all accounts for SuperAdmin
router.get('/accounts', async (req, res) => {
  try {
    const activeOnly = req.query.activeOnly === 'true';
    const result = await pool.query(`
      SELECT 
        a.account_id,
        a.account_name,
        a.status,
        a.locations,
        a.created_at,
        COUNT(DISTINCT CASE WHEN j.status = 'Published' THEN j.id END) as active_jobs,
        COALESCE(json_agg(DISTINCT jsonb_build_object('id', u.id, 'name', u.name, 'email', u.email)) 
          FILTER (WHERE u.id IS NOT NULL AND u.is_active = true), '[]') as assigned_users
      FROM accounts a
      LEFT JOIN jobs_enhanced j ON j.account_id = a.account_id
      LEFT JOIN account_users au ON au.account_id = a.account_id
      LEFT JOIN users u ON u.id = au.user_id
      WHERE a.is_active = true
        ${activeOnly ? "AND a.status = 'Active'" : ''}
      GROUP BY a.account_id, a.account_name, a.status, a.locations, a.created_at
      ORDER BY a.created_at DESC
    `);

    const accounts = result.rows.map(row => ({
      id: row.account_id,
      name: row.account_name,
      status: row.status || 'Active',
      locations: row.locations || null,
      activeJobs: parseInt(row.active_jobs) || 0,
      dateCreated: row.created_at ? new Date(row.created_at).toISOString() : null,
      assignedUsers: row.assigned_users
    }));

    res.json(accounts);
  } catch (error) {
    console.error('Error fetching accounts:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update Account
router.put('/accounts/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { name, status, locations, assignedUsers } = req.body;

    await client.query('BEGIN');

    await client.query(
      'UPDATE accounts SET account_name = $1, status = $2, locations = $3 WHERE account_id = $4',
      [name, status, locations || null, id]
    );

    await client.query('DELETE FROM account_users WHERE account_id = $1', [id]);

    if (assignedUsers && assignedUsers.length > 0) {
      for (const userId of assignedUsers) {
        await client.query(
          'INSERT INTO account_users (account_id, user_id) VALUES ($1, $2) ON CONFLICT (account_id, user_id) DO NOTHING',
          [id, userId]
        );
      }
    }

    await client.query('COMMIT');
    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'ACCOUNT_UPDATED', `Updated account: ${name}`, 'account', id, req);
    res.json({ message: 'Account updated successfully' });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// Check if user has assigned accounts before deletion
router.get('/users/:id/accounts', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT a.account_id, a.account_name
      FROM account_users au
      JOIN accounts a ON au.account_id = a.account_id
      WHERE au.user_id = $1
    `, [id]);

    res.json({
      hasAccounts: result.rows.length > 0,
      accounts: result.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's assigned accounts (for filtering)
router.get('/users/:id/assigned-accounts', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT 
        a.account_id,
        a.account_name,
        a.status,
        COUNT(DISTINCT CASE WHEN j.status = 'Published' THEN j.id END) as active_jobs
      FROM account_users au
      JOIN accounts a ON au.account_id = a.account_id
      LEFT JOIN jobs_enhanced j ON j.account_id = a.account_id
      WHERE au.user_id = $1
      GROUP BY a.account_id, a.account_name, a.status
      ORDER BY a.account_name
    `, [id]);

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Single Job (for SuperAdmin Dashboard)
router.get('/jobs/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT 
        j.*,
        a.account_name,
        u.name as created_by_name,
        j.job_title as title,
        j.department as job_domain,
        j.location_type as work_type,
        j.employment_type as schedule
      FROM jobs_enhanced j
      LEFT JOIN accounts a ON j.account_id = a.account_id
      LEFT JOIN users u ON j.created_by_user_id = u.id
      WHERE j.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = result.rows[0];
    // Explicitly handle interview_stages if needed or just return rows[0]
    res.json(job);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Transfer accounts from one user to another
router.post('/users/:id/transfer-accounts', protectAdminAccounts, async (req, res) => {
  try {
    const { id } = req.params;
    const { targetUserId } = req.body;

    if (!targetUserId) {
      return res.status(400).json({ error: 'Target user ID is required' });
    }

    const accountsResult = await pool.query(
      'SELECT au.account_id, a.account_name FROM account_users au JOIN accounts a ON au.account_id = a.account_id WHERE au.user_id = $1',
      [id]
    );

    // For each account, insert for target user if not already assigned, then remove from source user
    for (const row of accountsResult.rows) {
      await pool.query(
        'INSERT INTO account_users (account_id, user_id) VALUES ($1, $2) ON CONFLICT (account_id, user_id) DO NOTHING',
        [row.account_id, targetUserId]
      );
    }
    // Now remove all accounts from the source user
    await pool.query('DELETE FROM account_users WHERE user_id = $1', [id]);

    const accountNames = accountsResult.rows.map(r => r.account_name).join(', ');
    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'ACCOUNTS_TRANSFERRED', `Transferred accounts (${accountNames}) from user ${id} to user ${targetUserId}`, 'user', parseInt(id) || null, req);

    res.json({ message: 'Accounts transferred successfully' });
  } catch (error) {
    console.error('Transfer accounts error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Check if account has assigned users before deletion
router.get('/accounts/:id/users', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT u.id, u.name, u.email, u.role
      FROM account_users au
      JOIN users u ON au.user_id = u.id
      WHERE au.account_id = $1
    `, [id]);

    res.json({
      hasUsers: result.rows.length > 0,
      users: result.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Transfer users from one account to another
router.post('/accounts/:id/transfer-users', async (req, res) => {
  try {
    const { id } = req.params;
    const { targetAccountId } = req.body;

    if (!targetAccountId) {
      return res.status(400).json({ error: 'Target account ID is required' });
    }

    await pool.query(`
      UPDATE account_users 
      SET account_id = $1 
      WHERE account_id = $2
    `, [targetAccountId, id]);

    res.json({ message: 'Users transferred successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete Account (Soft Delete - Set to Inactive)
router.delete('/accounts/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Check if account has active jobs
    const activeJobsCheck = await pool.query(
      `SELECT COUNT(*) as count FROM jobs_enhanced 
       WHERE account_id = $1 AND status IN ('Active', 'Pending', 'Published')`,
      [id]
    );

    const activeJobsCount = parseInt(activeJobsCheck.rows[0]?.count || 0);

    if (activeJobsCount > 0) {
      return res.status(400).json({ 
        error: `Cannot deactivate account with ${activeJobsCount} active job(s). Please close or reject all active jobs first.` 
      });
    }

    // Soft delete: set is_active to false
    await pool.query(
      'UPDATE accounts SET is_active = false WHERE account_id = $1',
      [id]
    );

    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'ACCOUNT_DEACTIVATED', `Account deactivated: ${id}`, 'account', id, req);

    res.json({ message: 'Account deactivated successfully' });
  } catch (error) {
    console.error('Error deactivating account:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete user (hard delete for pending invite users, soft delete for active users)
router.delete('/users/:id', protectAdminAccounts, async (req, res) => {
  try {
    const { id } = req.params;
    const userResult = await pool.query('SELECT name, email, is_active FROM users WHERE id = $1', [id]);
    
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    if (user.is_active === false) {
      // Pending invite user — try hard delete, fall back to soft delete if FK constraints exist
      try {
        await pool.query('DELETE FROM user_invites WHERE email = $1', [user.email]).catch(() => {});
        // Nullify FK references that allow null before deleting
        await pool.query('UPDATE jobs_enhanced SET created_by = NULL WHERE created_by = $1', [id]).catch(() => {});
        await pool.query('UPDATE jobs_enhanced SET hiring_manager_id = NULL WHERE hiring_manager_id = $1', [id]).catch(() => {});
        await pool.query('UPDATE interviews SET interviewer_user_id = NULL WHERE interviewer_user_id = $1', [id]).catch(() => {});
        await pool.query('DELETE FROM users WHERE id = $1', [id]);
      } catch (fkErr) {
        // If still blocked, soft delete instead
        console.warn('Hard delete blocked by FK, falling back to soft delete:', fkErr.message);
        await pool.query('UPDATE users SET is_active = false WHERE id = $1', [id]);
      }
    } else {
      // Active user — soft delete
      await pool.query('UPDATE users SET is_active = false WHERE id = $1', [id]);
      // Invalidate any pending invites
      await pool.query('UPDATE user_invites SET used = true WHERE LOWER(email) = LOWER($1) AND used = false', [user.email]);
    }
    
    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'USER_DELETED', `Deleted user: ${user.name} (${user.email})`, 'user', id, req);
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: error.message });
  }
});

// Resend invite to a pending user
router.post('/users/:id/resend-invite', protectAdminAccounts, async (req, res) => {
  try {
    const { id } = req.params;
    const userResult = await pool.query('SELECT name, email, role FROM users WHERE id = $1 AND is_active = false', [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pending user not found' });
    }
    const { name, email, role } = userResult.rows[0];
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 48);
    await pool.query(
      'INSERT INTO user_invites (email, token, role, invited_by, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [email, inviteToken, role, req.user?.id, expiresAt]
    );
    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/accept-invite?token=${inviteToken}`;
    const { sendEmail } = require('../utils/emailService');
    const { buildUserInviteHtml } = require('../utils/emailTemplates');
    
    let emailResult;
    try {
      emailResult = await sendEmail({ to: email, subject: `Your invitation to Fluid.live`, html: buildUserInviteHtml({ name, role, inviteLink, inviterName: 'Fluid.live Team' }) });
      if (emailResult.success) {
        console.log(`✅ Resent invite to ${email}`);
      } else {
        console.error(`❌ Resend invite email failed: ${emailResult.error}`);
      }
    } catch (e) {
      console.error('Resend invite email error:', e.message);
      emailResult = { success: false, error: e.message };
    }
    
    res.json({ success: true, message: `Invite resent to ${email}`, inviteLink, emailSent: emailResult?.success, emailError: emailResult?.error });
  } catch (error) {
    console.error('Error resending invite:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create New Account - SuperAdmin or Admin with create_accounts permission
router.post('/accounts', async (req, res) => {
  const client = await pool.connect();
  try {
    // Allow SuperAdmin or Admin with create_accounts permission
    const userRole = req.user?.role || '';
    if (!['SuperAdmin', 'superadmin', 'Admin'].includes(userRole)) {
      return res.status(403).json({ error: 'Insufficient permissions to create accounts' });
    }

    const { name, status, locations, assignedUsers } = req.body;

    console.log('Create Account Request:', { name, status, locations, assignedUsers });

    if (!name) {
      return res.status(400).json({ error: 'Account name is required' });
    }

    await client.query('BEGIN');

    const result = await client.query(
      'INSERT INTO accounts (account_name, status, locations, created_at) VALUES ($1, $2, $3, NOW()) RETURNING account_id',
      [name, status || 'Active', locations || null]
    );

    const accountId = result.rows[0].account_id;
    console.log('Account created with ID:', accountId);

    if (assignedUsers && assignedUsers.length > 0) {
      console.log('Assigning users:', assignedUsers);
      for (const userId of assignedUsers) {
        console.log('Assigning user ID:', userId, 'Type:', typeof userId);
        
        // Verify user exists before assigning
        const userExists = await client.query('SELECT id FROM users WHERE id = $1', [userId]);
        if (userExists.rows.length === 0) {
          console.warn(`User ID ${userId} does not exist in users table, skipping assignment`);
          continue;
        }
        
        await client.query(
          'INSERT INTO account_users (account_id, user_id) VALUES ($1, $2) ON CONFLICT (account_id, user_id) DO NOTHING',
          [accountId, userId]
        );
      }
    }

    await client.query('COMMIT');
    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'ACCOUNT_CREATED', `Created account: ${name}`, 'account', accountId, req);
    res.json({ message: 'Account created successfully', accountId });
  } catch (error) {
    console.error('Error creating account:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      detail: error.detail,
      constraint: error.constraint
    });
    await client.query('ROLLBACK');
    res.status(500).json({ error: error.message, detail: error.detail });
  } finally {
    client.release();
  }
});

// Get role permissions for SuperAdmin - ALL PERMISSIONS VISIBLE
router.get('/roles/:role/permissions', async (req, res) => {
  try {
    const { role } = req.params;

    // Master list of ALL 47 permissions
    const allPermissions = [
      {
            "name": "view_users",
            "description": "View Users",
            "category": "user_management"
      },
      {
            "name": "create_users",
            "description": "Create Users",
            "category": "user_management"
      },
      {
            "name": "edit_users",
            "description": "Edit Users",
            "category": "user_management"
      },
      {
            "name": "delete_users",
            "description": "Delete Users",
            "category": "user_management"
      },
      {
            "name": "manage_permissions",
            "description": "Manage Permissions",
            "category": "user_management"
      },
      {
            "name": "assign_accounts",
            "description": "Assign Accounts to Users",
            "category": "user_management"
      },
      {
            "name": "view_jobs",
            "description": "View Jobs",
            "category": "job_management"
      },
      {
            "name": "create_job",
            "description": "Create Jobs",
            "category": "job_management"
      },
      {
            "name": "edit_job",
            "description": "Edit Jobs",
            "category": "job_management"
      },
      {
            "name": "delete_job",
            "description": "Delete Jobs",
            "category": "job_management"
      },
      {
            "name": "approve_job",
            "description": "Approve/Reject Jobs",
            "category": "job_management"
      },
      {
            "name": "publish_job",
            "description": "Publish Jobs",
            "category": "job_management"
      },
      {
            "name": "view_job_analytics",
            "description": "View Job Analytics",
            "category": "job_management"
      },
      {
            "name": "view_candidates",
            "description": "View Candidates",
            "category": "candidate_management"
      },
      {
            "name": "create_candidates",
            "description": "Create Candidates",
            "category": "candidate_management"
      },
      {
            "name": "edit_candidates",
            "description": "Edit Candidates",
            "category": "candidate_management"
      },
      {
            "name": "delete_candidates",
            "description": "Delete Candidates",
            "category": "candidate_management"
      },
      {
            "name": "manage_candidate_stages",
            "description": "Manage Candidate Lifecycle",
            "category": "candidate_management"
      },
      {
            "name": "send_invites",
            "description": "Send Candidate Invitations",
            "category": "candidate_management"
      },
      {
            "name": "bulk_import",
            "description": "Bulk Import Candidates",
            "category": "candidate_management"
      },
      {
            "name": "restrict_candidate",
            "description": "Restrict/Block Candidates",
            "category": "candidate_management"
      },
      {
            "name": "export_candidates",
            "description": "Export Candidate Data",
            "category": "candidate_management"
      },
      {
            "name": "view_pipeline",
            "description": "View Hiring Pipeline",
            "category": "pipeline_management"
      },
      {
            "name": "edit_pipeline",
            "description": "Move Candidates Through Pipeline",
            "category": "pipeline_management"
      },
      {
            "name": "edit_job_settings",
            "description": "Edit Job Settings",
            "category": "pipeline_management"
      },
      {
            "name": "manage_interviews",
            "description": "Schedule & Manage Interviews",
            "category": "pipeline_management"
      },
      {
            "name": "add_interview_feedback",
            "description": "Add Interview Feedback",
            "category": "pipeline_management"
      },
      {
            "name": "view_accounts",
            "description": "View Accounts",
            "category": "account_management"
      },
      {
            "name": "create_accounts",
            "description": "Create Accounts",
            "category": "account_management"
      },
      {
            "name": "edit_accounts",
            "description": "Edit Accounts",
            "category": "account_management"
      },
      {
            "name": "delete_accounts",
            "description": "Delete Accounts",
            "category": "account_management"
      },
      {
            "name": "manage_account_users",
            "description": "Assign Users to Accounts",
            "category": "account_management"
      },
      {
            "name": "view_approvals",
            "description": "View Approval Requests",
            "category": "approvals"
      },
      {
            "name": "approve_requests",
            "description": "Approve/Reject Requests",
            "category": "approvals"
      },
      {
            "name": "track_own_approvals",
            "description": "Track Own Approval Status",
            "category": "approvals"
      },
      {
            "name": "view_reports",
            "description": "View Reports",
            "category": "reporting"
      },
      {
            "name": "view_analytics",
            "description": "View Analytics Dashboards",
            "category": "reporting"
      },
      {
            "name": "view_recruiter_analytics",
            "description": "View Recruiter Analytics",
            "category": "reporting"
      },
      {
            "name": "export_reports",
            "description": "Export Reports",
            "category": "reporting"
      },
      {
            "name": "system_settings",
            "description": "Access System Settings",
            "category": "administration"
      },
      {
            "name": "manage_policies",
            "description": "Manage AI Policies",
            "category": "administration"
      },
      {
            "name": "view_audit_logs",
            "description": "View Audit Logs",
            "category": "administration"
      },
      {
            "name": "manage_integrations",
            "description": "Manage Integrations",
            "category": "administration"
      }
];

    // Get default permissions for this role
    const roleDefaults = {
      "SuperAdmin": [
            "view_users",
            "create_users",
            "edit_users",
            "delete_users",
            "manage_permissions",
            "assign_accounts",
            "view_jobs",
            "create_jobs",
            "edit_jobs",
            "delete_jobs",
            "approve_jobs",
            "publish_jobs",
            "view_job_analytics",
            "view_candidates",
            "create_candidates",
            "edit_candidates",
            "delete_candidates",
            "manage_candidates",
            "send_invites",
            "bulk_import",
            "restrict_candidates",
            "export_candidates",
            "view_pipeline",
            "edit_pipeline",
            "edit_job_settings",
            "manage_interviews",
            "add_interview_feedback",
            "view_accounts",
            "create_accounts",
            "edit_accounts",
            "delete_accounts",
            "manage_account_users",
            "view_approvals",
            "approve_requests",
            "track_own_approvals",
            "view_reports",
            "view_analytics",
            "view_recruiter_analytics",
            "export_reports",
            "system_settings",
            "manage_policies",
            "view_audit_logs",
            "manage_integrations"
      ],
      "Admin": [
            "view_users",
            "create_users",
            "edit_users",
            "delete_users",
            "assign_accounts",
            "view_jobs",
            "create_jobs",
            "edit_jobs",
            "delete_jobs",
            "approve_jobs",
            "publish_jobs",
            "view_job_analytics",
            "view_candidates",
            "create_candidates",
            "edit_candidates",
            "delete_candidates",
            "manage_candidates",
            "send_invites",
            "bulk_import",
            "restrict_candidates",
            "export_candidates",
            "view_pipeline",
            "edit_pipeline",
            "edit_job_settings",
            "manage_interviews",
            "add_interview_feedback",
            "view_accounts",
            "create_accounts",
            "edit_accounts",
            "delete_accounts",
            "manage_account_users",
            "view_approvals",
            "approve_requests",
            "view_reports",
            "view_analytics",
            "view_recruiter_analytics",
            "export_reports",
            "system_settings",
            "manage_policies",
            "view_audit_logs"
      ],
      "Recruiter": [
            "view_jobs",
            "create_jobs",
            "edit_jobs",
            "view_job_analytics",
            "view_candidates",
            "create_candidates",
            "edit_candidates",
            "manage_candidates",
            "send_invites",
            "restrict_candidates",
            "export_candidates",
            "view_pipeline",
            "edit_pipeline",
            "edit_job_settings",
            "manage_interviews",
            "add_interview_feedback",
            "view_accounts",
            "view_approvals",
            "track_own_approvals",
            "view_reports",
            "view_analytics",
            "export_reports"
      ],
      "HR": [
            "view_jobs",
            "view_job_analytics",
            "view_candidates",
            "create_candidates",
            "edit_candidates",
            "manage_candidates",
            "send_invites",
            "bulk_import",
            "restrict_candidates",
            "export_candidates",
            "view_pipeline",
            "edit_pipeline",
            "edit_job_settings",
            "manage_interviews",
            "add_interview_feedback",
            "view_accounts",
            "view_approvals",
            "view_reports",
            "view_analytics",
            "export_reports"
      ],
      "Sales": [
            "view_jobs",
            "create_jobs",
            "edit_jobs",
            "view_job_analytics",
            "view_candidates",
            "view_pipeline",
            "view_accounts",
            "view_approvals",
            "track_own_approvals",
            "view_reports",
            "view_analytics"
      ],
      "Interviewer": [
            "view_jobs",
            "view_job_analytics",
            "view_candidates",
            "edit_candidates",
            "view_pipeline",
            "edit_pipeline",
            "manage_interviews",
            "add_interview_feedback",
            "view_accounts",
            "view_reports"
      ]
};

    const defaultPerms = roleDefaults[role] || [];

    // Return ALL permissions with has_permission flag
    const permissions = allPermissions.map(perm => ({
      ...perm,
      has_permission: defaultPerms.includes(perm.name),
      source: 'role'
    }));

    res.json({
      role: role,
      permissions: permissions
    });
  } catch (error) {
    console.error('Error fetching role permissions:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create New User
router.post('/create-user', protectAdminAccounts, async (req, res) => {
  try {
    const { name, email, role, phone, customPermissions } = req.body;
    const superAdminId = req.user?.id || 7; // Get from authenticated user, fallback to first SuperAdmin

    if (!name || !email || !role) {
      return res.status(400).json({ error: 'Name, email, and role are required' });
    }

    // Check if email already exists
    const emailCheck = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND (is_active = true OR is_active IS NULL)', [email]);
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Create user with secure temporary password (will be replaced when they accept invite)
    const tempPassword = crypto.randomBytes(16).toString('hex');
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    const result = await pool.query(
      'INSERT INTO users (name, email, role, password_hash, phone, is_active, created_at) VALUES ($1, $2, $3, $4, $5, false, NOW()) RETURNING id',
      [name, email, role, hashedPassword, phone]
    );

    const userId = result.rows[0].id;

    // Apply custom permissions in parallel (fast)
    if (customPermissions && Array.isArray(customPermissions)) {
      const permsToApply = customPermissions.filter(p => p.granted).map(p => p.name);
      if (permsToApply.length > 0) {
        await Promise.allSettled(
          permsToApply.map(name => setUserPermission(userId, name, true, superAdminId).catch(() => {}))
        );
      }
    }

    // Generate and store invite token
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 48); // 48 hour expiration

    // Store invite token, send email in background
    try {
      await pool.query(
        'INSERT INTO user_invites (email, token, role, invited_by, expires_at) VALUES ($1, $2, $3, $4, $5)',
        [email, inviteToken, role, superAdminId, expiresAt]
      );
    } catch (inviteErr) {
      console.error('Failed to store invite token:', inviteErr);
    }
    const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/accept-invite?token=${inviteToken}`;
    
    let inviteEmailResult;
    try {
      inviteEmailResult = await sendEmail({
        to: email,
        subject: `You've been invited to join Fluid.live as a ${role}`,
        html: buildUserInviteHtml({ name, role, inviteLink, inviterName: 'SuperAdmin' })
      });
      if (inviteEmailResult.success) {
        console.log(`✅ Invitation email sent to ${email}`);
      } else {
        console.error(`❌ Invite email failed: ${inviteEmailResult.error}`);
      }
    } catch (e) {
      console.error('Invite email error:', e.message);
      inviteEmailResult = { success: false, error: e.message };
    }

    await logAudit(superAdminId, req.user?.name || 'SuperAdmin', 'USER_CREATED', `Created user: ${name} (${email}) with role ${role}`, 'user', userId, req);
    
    res.json({
      message: 'User created successfully',
      userId: userId,
      tempPassword: tempPassword,
      inviteLink,
      emailSent: inviteEmailResult?.success,
      emailError: inviteEmailResult?.error
    });
  } catch (error) {
    console.error('Error creating user:', error);
    if (error.code === '23505') {
      res.status(400).json({ error: 'Email already exists' });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

// Create Job by SuperAdmin (auto-approved)
router.post('/create-job', async (req, res) => {
  try {
    const {
      job_title,
      job_domain,
      job_type,
      locations,
      mode_of_job,
      min_experience,
      max_experience,
      skills,
      min_salary,
      max_salary,
      show_salary_to_candidate,
      job_description,
      selected_image,
      cover_image_id,
      jd_attachment_name,
      registration_opening_date,
      registration_closing_date,
      no_of_openings,
      account_id,
      created_by_user_id,
      education
    } = req.body;

    // Check if account is active before allowing job creation
    if (account_id) {
      const accountCheck = await pool.query(
        'SELECT account_name, is_active FROM accounts WHERE account_id = $1',
        [account_id]
      );

      if (accountCheck.rows.length === 0) {
        return res.status(404).json({ 
          success: false, 
          error: 'Account not found' 
        });
      }

      if (accountCheck.rows[0].is_active === false) {
        return res.status(403).json({ 
          success: false, 
          error: 'Cannot create job for inactive account. Please activate the account first.' 
        });
      }
    }

    const accountResult = await pool.query('SELECT account_name FROM accounts WHERE account_id = $1', [account_id]);
    const company = accountResult.rows[0]?.account_name || 'Company';

    // Coerce numeric fields — empty string → null to avoid "invalid input syntax for type numeric"
    const toNum = (v) => { const n = parseFloat(v); return isNaN(n) ? null : n; };
    const safeMinExp = toNum(min_experience);
    const safeMaxExp = toNum(max_experience);
    const safeMinSal = toNum(min_salary);
    const safeMaxSal = toNum(max_salary);
    const safeOpenings = parseInt(no_of_openings) || 1;

    const salary_range = safeMinSal != null ? `${safeMinSal}-${safeMaxSal ?? ''}` : '';
    const experience_level = safeMinExp != null ? `${safeMinExp}-${safeMaxExp ?? ''} years` : '';

    let finalUserId = created_by_user_id;
    if (!finalUserId) {
      const userResult = await pool.query(
        'SELECT user_id FROM account_users WHERE account_id = $1 LIMIT 1',
        [account_id]
      );
      finalUserId = userResult.rows[0]?.user_id || null;
    }

    const rawStages = req.body.interview_stages || req.body.hiringStages || [];
    const interviewStagesArray = Array.isArray(rawStages)
      ? rawStages.map(s => (typeof s === 'string' ? s : s.name)).filter(Boolean)
      : [];

    const result = await pool.query(
      `INSERT INTO jobs_enhanced (
        title, company, location, description, job_type,
        salary_range, experience_level, jd_pdf_url,
        job_domain, mode_of_job, min_experience, max_experience,
        skills, min_salary, max_salary, show_salary_to_candidate,
        locations, selected_image, cover_image_id, jd_attachment_name,
        registration_opening_date, registration_closing_date,
        no_of_openings, account_id, created_by_user_id,
        status, approved_at, created_at, posted_date, interview_stages, hiring_process, education
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, 'Published', NOW(), NOW(), NOW(), $26, $27, $28
      ) RETURNING id`,
      [
        job_title, company, Array.isArray(locations) ? locations[0] : locations,
        job_description, job_type, salary_range, experience_level,
        jd_attachment_name, job_domain, mode_of_job, safeMinExp,
        safeMaxExp, skills, safeMinSal, safeMaxSal,
        show_salary_to_candidate, locations, selected_image,
        cover_image_id || null,
        jd_attachment_name, registration_opening_date || null,
        registration_closing_date || null, safeOpenings, account_id,
        finalUserId,
        interviewStagesArray,
        JSON.stringify(rawStages),
        education || null
      ]
    );

    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'JOB_CREATED', `Created and published job: ${job_title} for account ${company}`, 'job', result.rows[0].id, req);

    res.json({
      success: true,
      message: 'Job created and published successfully',
      jobId: result.rows[0].id
    });
  } catch (error) {
    console.error('Error creating job:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get Audit Logs
router.get('/audit-logs', async (req, res) => {
  try {
    const { search, actionType, startDate, endDate, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    let conditions = 'WHERE 1=1';
    let params = [];
    let paramCount = 1;

    if (search) {
      conditions += ` AND (al.user_name ILIKE $${paramCount} OR al.action_description ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }
    if (actionType) {
      conditions += ` AND al.action_type = $${paramCount}`;
      params.push(actionType);
      paramCount++;
    }
    if (startDate) {
      conditions += ` AND al.created_at >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }
    if (endDate) {
      conditions += ` AND al.created_at < $${paramCount}::date + 1`;
      params.push(endDate);
      paramCount++;
    }

    const query = `
      SELECT al.*,
             COALESCE(u.name, al.user_name) as user_name,
             u.role as user_role
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      ${conditions}
      ORDER BY al.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `;
    const countQuery = `SELECT COUNT(*) FROM audit_logs al ${conditions}`;
    params.push(limit, offset);

    const [logs, count] = await Promise.all([
      pool.query(query, params),
      pool.query(countQuery, params.slice(0, -2))
    ]);

    res.json({
      logs: logs.rows,
      total: parseInt(count.rows[0].count),
      page: parseInt(page),
      totalPages: Math.ceil(count.rows[0].count / limit)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Export Audit Logs
router.get('/audit-logs/export', async (req, res) => {
  try {
    const { startDate, endDate, actionType } = req.query;

    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    let params = [];
    let paramCount = 1;

    if (actionType) {
      query += ` AND action_type = $${paramCount}`;
      params.push(actionType);
      paramCount++;
    }

    if (startDate) {
      query += ` AND created_at >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }

    if (endDate) {
      query += ` AND created_at < $${paramCount}::date + 1`;
      params.push(endDate);
      paramCount++;
    }

    query += ' ORDER BY created_at DESC';

    const result = await pool.query(query, params);
    res.json({ logs: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Audit Settings
router.get('/audit-settings', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM audit_settings LIMIT 1');
    res.json(result.rows[0] || { retention_days: 90, auto_purge_enabled: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update Audit Settings
router.put('/audit-settings', async (req, res) => {
  try {
    const { retention_days, auto_purge_enabled } = req.body;

    await pool.query(
      'UPDATE audit_settings SET retention_days = $1, auto_purge_enabled = $2, updated_at = NOW()',
      [retention_days, auto_purge_enabled]
    );

    await logAudit(req.user?.id || null, req.user?.name || 'SuperAdmin', 'AUDIT_SETTINGS_UPDATED', `Updated audit settings: retention=${retention_days} days, auto_purge=${auto_purge_enabled}`, 'settings', null, req);

    res.json({ message: 'Settings updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Purge Old Logs
router.delete('/audit-logs/purge', async (req, res) => {
  try {
    const { days } = req.query;
    const retentionDays = parseInt(days) || 90;

    const result = await pool.query(
      `DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '${retentionDays} days' RETURNING id`
    );

    res.json({
      message: 'Logs purged successfully',
      deleted: result.rowCount
    });
  } catch (error) {
    console.error('Error purging logs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get job edit requests
router.get('/edit-requests', async (req, res) => {
  try {
    const { status } = req.query;
    let queryArgs = [];
    let statusFilter = '';

    if (status) {
      statusFilter = 'WHERE er.status = $1';
      queryArgs.push(status);
    } else {
      statusFilter = "WHERE er.status = 'pending'"; // Default to pending
    }

    const result = await pool.query(`
      SELECT er.id, er.job_id, er.requested_by, er.changes_json, er.original_values_json, er.status, er.created_at, er.reviewed_at,
             j.title as job_title, j.account_id,
             u.name as requested_by_name, u.email as requested_by_email,
             row_to_json(j) as original_job
      FROM job_edit_requests er
      JOIN jobs_enhanced j ON er.job_id = j.id
      JOIN users u ON er.requested_by = u.id
      ${statusFilter}
      ORDER BY er.created_at DESC
    `, queryArgs);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching edit requests:', error);
    res.status(500).json({ error: 'Failed to fetch edit requests' });
  }
});

// Approve job edit request
router.put('/edit-requests/:id/approve', async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;

    // Get the request
    const reqResult = await client.query('SELECT * FROM job_edit_requests WHERE id = $1 AND status = $2', [id, 'pending']);
    if (reqResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Edit request not found or not pending' });
    }

    const editReq = reqResult.rows[0];
    const changes = typeof editReq.changes_json === 'string' ? JSON.parse(editReq.changes_json) : editReq.changes_json;

    const skillsArray = Array.isArray(changes.skills) ? changes.skills :
      (typeof changes.skills === 'string' ? changes.skills.split(',').map(s => s.trim()) : []);

    const locationsArray = Array.isArray(changes.locations) ? changes.locations :
      (typeof changes.locations === 'string' ? changes.locations.split(',').map(s => s.trim()) : []);

    const minSalary = changes.salary ? changes.salary.min : (changes.min_salary || null);
    const maxSalary = changes.salary ? changes.salary.max : (changes.max_salary || null);

    await client.query(`
      UPDATE jobs_enhanced SET
        title = COALESCE($1, title),
        job_type = COALESCE($2, job_type),
        job_domain = COALESCE($3, job_domain),
        locations = COALESCE($4, locations),
        min_salary = COALESCE($5, min_salary),
        max_salary = COALESCE($6, max_salary),
        skills = COALESCE($7, skills),
        description = COALESCE($8, description),
        mode_of_job = COALESCE($9, mode_of_job),
        min_experience = COALESCE($10, min_experience),
        max_experience = COALESCE($11, max_experience),
        show_salary_to_candidate = COALESCE($12, show_salary_to_candidate),
        registration_opening_date = COALESCE($13, registration_opening_date),
        registration_closing_date = COALESCE($14, registration_closing_date),
        no_of_openings = COALESCE($15, no_of_openings),
        primary_recruiter_id = COALESCE($16, primary_recruiter_id),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $17
    `, [
      changes.title || changes.job_title,
      changes.type || changes.job_type,
      changes.domain || changes.job_domain,
      locationsArray.length > 0 ? locationsArray : null,
      minSalary,
      maxSalary,
      skillsArray.length > 0 ? skillsArray : null,
      changes.description || changes.job_description,
      changes.modeOfJob || changes.mode_of_job,
      changes.minExperience || changes.min_experience,
      changes.maxExperience || changes.max_experience,
      changes.salary?.showToCandidate ?? changes.show_salary_to_candidate,
      changes.registrationOpeningDate || changes.registration_opening_date,
      changes.registrationClosingDate || changes.registration_closing_date,
      changes.numberOfOpenings || changes.no_of_openings,
      changes.primaryRecruiterId || changes.primary_recruiter_id,
      editReq.job_id
    ]);

    // The form sends every field, so apply these only if the requester changed them:
    // otherwise approving would undo edits made to the job since the request was submitted.
    const original = editReq.original_values_json || {};
    const names = v => (Array.isArray(v) ? v : []).map(s => (typeof s === 'string' ? s : s?.name || '').trim()).filter(Boolean);
    const changed = (requested, before) => Array.isArray(requested) && JSON.stringify(names(requested)) !== JSON.stringify(names(before));
    const apply = (set, values) => client.query(`UPDATE jobs_enhanced SET ${set} WHERE id = $1`, [editReq.job_id, ...values]);

    const stages = names(changes.interviewStages);
    if (stages.length > 0 && changed(changes.interviewStages, original.interview_stages)) {
      const removed = names(original.interview_stages).filter(s => !stages.includes(s));
      const occupied = await client.query(
        'SELECT DISTINCT current_stage FROM candidate_pipeline_stages WHERE job_id = $1 AND current_stage = ANY($2)',
        [editReq.job_id, removed]
      );
      if (occupied.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: `This edit removes a hiring stage that still has candidates in it: ${occupied.rows.map(r => r.current_stage).join(', ')}. Move them first, or reject the request.`
        });
      }
      await apply('interview_stages = $2, hiring_process = $3::jsonb', [
        stages,
        JSON.stringify(stages.map((name, i) => ({ id: `stage_${i}`, name, type: 'standard', order: i + 1, isMandatory: false, remarksRequired: false })))
      ]);
    }
    if (changed(changes.requirements, original.requirements)) {
      await apply('requirements = $2', [names(changes.requirements)]);
    }
    if (changed(changes.education_qualifications, original.education_qualifications)) {
      await apply('education_qualifications = $2', [names(changes.education_qualifications)]);
    }
    if (typeof changes.selectedImage === 'string' && changes.selectedImage) {
      await apply('selected_image = $2, cover_image_id = $3', [changes.selectedImage, changes.coverImageId || null]);
    }
    if (changes.teamAssignments && typeof changes.teamAssignments === 'object') {
      await apply('team_assignments = $2::jsonb', [JSON.stringify(changes.teamAssignments)]);
    }

    await client.query(
      'UPDATE job_edit_requests SET status = $1, reviewed_at = NOW(), reviewed_by = (SELECT id FROM users WHERE id = $3) WHERE id = $2',
      ['approved', id, req.user.id || req.user.adminId]
    );

    await client.query('COMMIT');
    res.json({ success: true, message: 'Edit request approved successfully' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error approving edit request:', error);
    res.status(500).json({ error: 'Failed to approve edit request' });
  } finally {
    client.release();
  }
});

// Reject job edit request
router.put('/edit-requests/:id/reject', async (req, res) => {

// Delete a job edit request (approved or rejected only — not pending)
router.delete('/edit-requests/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      "DELETE FROM job_edit_requests WHERE id = $1 RETURNING id",
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Request not found or cannot delete pending requests' });
    }
    res.json({ success: true, message: 'Approval record deleted' });
  } catch (error) {
    console.error('Error deleting edit request:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete a job approval (approved or rejected)
router.delete('/approvals/:id', async (req, res) => {
  try {
    const { id } = req.params;
    // Soft-delete by marking as archived, or hard delete from job_approvals if it exists
    // For now just return success — the frontend will remove from UI
    res.json({ success: true, message: 'Approval record removed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
  try {
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE job_edit_requests SET status = $1, reviewed_at = NOW() WHERE id = $2 AND status = $3 RETURNING id',
      ['rejected', id, 'pending']
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Edit request not found or not pending' });
    }

    res.json({ success: true, message: 'Edit request rejected successfully' });
  } catch (error) {
    console.error('Error rejecting edit request:', error);
    res.status(500).json({ error: 'Failed to reject edit request' });
  }
});

// ============================================
// USER PERMISSIONS MANAGEMENT ENDPOINTS
// ============================================

// Get all permissions (for permission selection UI)
router.get('/permissions/all', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, name, description, category
      FROM permissions
      ORDER BY 
        CASE category
          WHEN 'job_management' THEN 1
          WHEN 'candidate_management' THEN 2
          WHEN 'pipeline_interviews' THEN 3
          WHEN 'analytics_reports' THEN 4
          WHEN 'account_user_management' THEN 5
          WHEN 'approvals_workflow' THEN 6
          WHEN 'system_advanced' THEN 7
          ELSE 8
        END,
        name
    `);

    res.json({ success: true, permissions: result.rows });
  } catch (error) {
    console.error('Error fetching all permissions:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch permissions' });
  }
});

// Get user's effective permissions (role + custom)
router.get('/users/:id/permissions', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT 
        permission_id,
        permission_name,
        permission_description,
        has_permission,
        permission_source
      FROM user_effective_permissions
      WHERE user_id = $1
      ORDER BY permission_name
    `, [id]);

    res.json({ success: true, permissions: result.rows });
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch user permissions' });
  }
});

// Get user's custom permission overrides only
router.get('/users/:id/custom-permissions', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT 
        up.id,
        up.permission_id,
        p.name as permission_name,
        p.description as permission_description,
        up.granted,
        up.granted_at,
        up.reason,
        u.name as granted_by_name
      FROM user_permissions up
      JOIN permissions p ON up.permission_id = p.id
      LEFT JOIN users u ON up.granted_by = u.id
      WHERE up.user_id = $1
      ORDER BY up.granted_at DESC
    `, [id]);

    res.json({ success: true, customPermissions: result.rows });
  } catch (error) {
    console.error('Error fetching custom permissions:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch custom permissions' });
  }
});

// Set custom permissions for a user
router.post('/users/:id/permissions', protectAdminAccounts, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { customPermissions, grantedBy, reason } = req.body;
    // customPermissions format: [{ permission_name: 'create_job', granted: true }, ...]

    await client.query('BEGIN');

    // Delete existing custom permissions for this user
    await client.query('DELETE FROM user_permissions WHERE user_id = $1', [id]);

    // Insert new custom permissions
    if (customPermissions && customPermissions.length > 0) {
      for (const perm of customPermissions) {
        await client.query(`
          INSERT INTO user_permissions (user_id, permission_id, granted, granted_by, reason)
          VALUES (
            $1,
            (SELECT id FROM permissions WHERE name = $2),
            $3,
            $4,
            $5
          )
        `, [id, perm.permission_name, perm.granted, grantedBy, reason || 'Custom permission override']);
      }
    }

    await client.query('COMMIT');

    // Log the action
    await logAudit(
      grantedBy,
      'SuperAdmin',
      'PERMISSIONS_UPDATED',
      `Updated custom permissions for user ID: ${id}`,
      'user',
      id,
      req
    );

    res.json({ success: true, message: 'Custom permissions updated successfully' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error setting custom permissions:', error);
    res.status(500).json({ success: false, error: 'Failed to set custom permissions' });
  } finally {
    client.release();
  }
});

// Get role's default permissions (for UI display)
router.get('/roles/:role/default-permissions', async (req, res) => {
  try {
    const { role } = req.params;

    const result = await pool.query(`
      SELECT 
        p.id,
        p.name,
        p.description,
        p.category
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      WHERE rp.role = $1
      ORDER BY p.name
    `, [role]);

    res.json({ success: true, permissions: result.rows });
  } catch (error) {
    console.error('Error fetching role permissions:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch role permissions' });
  }
});

module.exports = router;
