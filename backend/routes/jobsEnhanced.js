const express = require('express');
const { stripSalary } = require('../utils/stripSalary');
const pool = require('../config/database');
const multer = require('multer');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const { logAudit } = require('../middleware/auditLogger');
const { authenticateToken } = require('../middleware/auth');
const { emit } = require('../services/realtimeService');
const router = express.Router();
const { uploadJobPDF, uploadToCloudinary } = require('../services/cloudinaryService');

// Cloudinary — image URLs are already permanent CDN URLs, no presigning needed
async function getFreshImageUrl(storedUrl) {
  if (!storedUrl) return null;
  // Cloudinary URLs are permanent — return as-is
  // Legacy MinIO presigned URLs (contain X-Amz-Signature) — return null so they show as broken
  if (storedUrl.includes('X-Amz-Signature')) return null;
  return storedUrl;
}

// Memory storage — PDFs go straight to Cloudinary
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    file.mimetype === 'application/pdf' ? cb(null, true) : cb(new Error('Only PDF files allowed'));
  },
  limits: { fileSize: 10 * 1024 * 1024 }
});

async function uploadJdToMinio(file) {
  return await uploadJobPDF(file);
}

// Get job counts
router.get('/counts', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_jobs,
        COUNT(CASE WHEN status = 'Published' THEN 1 END) as published_jobs,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_jobs,
        COUNT(CASE WHEN status IN ('Published', 'active') THEN 1 END) as active_published_jobs,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_jobs,
        COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected_jobs
      FROM jobs_enhanced
    `);

    res.json({
      success: true,
      counts: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching job counts:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Submit an edit request for a job (used by recruiters)
router.post('/edit-request', authenticateToken, async (req, res) => {
  try {
    const { job_id, changes_json } = req.body;
    const requested_by = req.user.id;

    if (!job_id || !changes_json) {
      return res.status(400).json({ success: false, error: 'job_id and changes_json are required' });
    }

    // Fetch current job data to store as original_values
    const jobResult = await pool.query('SELECT * FROM jobs_enhanced WHERE id = $1', [job_id]);
    if (jobResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }
    const originalJob = jobResult.rows[0];

    const result = await pool.query(
      `INSERT INTO job_edit_requests (job_id, requested_by, changes_json, original_values_json, status, created_at) 
       VALUES ($1, $2, $3, $4, 'pending', NOW()) 
       RETURNING id`,
      [job_id, requested_by, JSON.stringify(changes_json), JSON.stringify(originalJob)]
    );

    res.json({
      success: true,
      message: 'Edit request submitted successfully',
      requestId: result.rows[0].id
    });
  } catch (error) {
    console.error('Error submitting edit request:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Get user's own edit requests
router.get('/edit-requests/my-requests', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const result = await pool.query(`
      SELECT 
        jer.*,
        j.title as job_title,
        u.name as requested_by_name,
        r.name as reviewed_by_name
      FROM job_edit_requests jer
      JOIN jobs_enhanced j ON jer.job_id = j.id
      JOIN users u ON jer.requested_by = u.id
      LEFT JOIN users r ON jer.reviewed_by = r.id
      WHERE jer.requested_by = $1
      ORDER BY jer.created_at DESC
    `, [userId]);

    res.json({ success: true, requests: result.rows });
  } catch (error) {
    console.error('Error fetching user edit requests:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Get all approval items submitted by the current user (job postings + edit requests)
router.get('/my-approvals', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role; // 'Recruiter', 'Sales', 'HR', 'Interviewer'
    const { status } = req.query;

    const queries = [];

    // --- Job postings (Recruiter, Sales can create jobs) ---
    const canCreateJobs = ['Recruiter', 'Sales', 'Admin', 'SuperAdmin'].includes(userRole);
    if (canCreateJobs) {
      let jobsQuery = `
        SELECT 
          j.id, j.title as job_title, j.status, j.created_at, j.approved_at,
          j.rejection_reason, j.created_by_user_id,
          a.account_name,
          'job_posting' as approval_type
        FROM jobs_enhanced j
        LEFT JOIN accounts a ON j.account_id = a.account_id
        WHERE j.created_by_user_id = $1
          AND j.status IN ('pending', 'Published', 'rejected')
      `;
      if (status === 'pending') jobsQuery += ` AND j.status = 'pending'`;
      else if (status === 'approved') jobsQuery += ` AND j.status = 'Published'`;
      else if (status === 'rejected') jobsQuery += ` AND j.status = 'rejected'`;
      jobsQuery += ` ORDER BY j.created_at DESC`;
      queries.push(pool.query(jobsQuery, [userId]));
    } else {
      queries.push(Promise.resolve({ rows: [] }));
    }

    // --- Edit requests (Recruiter, HR, Sales can submit edits) ---
    const canEditJobs = ['Recruiter', 'Sales', 'HR', 'Admin', 'SuperAdmin'].includes(userRole);
    if (canEditJobs) {
      let editsQuery = `
        SELECT 
          jer.id, j.title as job_title, jer.status, jer.created_at,
          jer.reviewed_at as approved_at, jer.review_notes as rejection_reason,
          jer.requested_by as created_by_user_id, jer.changes_json, jer.original_values_json,
          u.name as reviewed_by_name,
          'job_edit' as approval_type
        FROM job_edit_requests jer
        JOIN jobs_enhanced j ON jer.job_id = j.id
        LEFT JOIN users u ON jer.reviewed_by = u.id
        WHERE jer.requested_by = $1
      `;
      if (status === 'pending') editsQuery += ` AND jer.status = 'pending'`;
      else if (status === 'approved') editsQuery += ` AND jer.status = 'approved'`;
      else if (status === 'rejected') editsQuery += ` AND jer.status = 'rejected'`;
      editsQuery += ` ORDER BY jer.created_at DESC`;
      queries.push(pool.query(editsQuery, [userId]));
    } else {
      queries.push(Promise.resolve({ rows: [] }));
    }

    // --- Candidate restrictions (Recruiter, HR can restrict candidates) ---
    const canRestrictCandidates = ['Recruiter', 'HR', 'Admin', 'SuperAdmin'].includes(userRole);
    if (canRestrictCandidates) {
      let restrictQuery = `
        SELECT 
          cra.id, cra.candidate_name, cra.status, cra.created_at,
          cra.approved_at, cra.rejection_reason,
          cra.requested_by as created_by_user_id,
          cra.restriction_reason, cra.requested_by_name, cra.requested_by_role,
          'candidate_restriction' as approval_type
        FROM candidate_restriction_approvals cra
        WHERE cra.requested_by = $1
      `;
      if (status === 'pending') restrictQuery += ` AND cra.status = 'pending'`;
      else if (status === 'approved') restrictQuery += ` AND cra.status = 'approved'`;
      else if (status === 'rejected') restrictQuery += ` AND cra.status = 'rejected'`;
      restrictQuery += ` ORDER BY cra.created_at DESC`;
      queries.push(pool.query(restrictQuery, [userId]));
    } else {
      queries.push(Promise.resolve({ rows: [] }));
    }

    const [jobsResult, editsResult, restrictResult] = await Promise.all(queries);

    const combined = [...jobsResult.rows, ...editsResult.rows, ...restrictResult.rows]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    res.json({ success: true, approvals: combined });
  } catch (error) {
    console.error('Error fetching my approvals:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Get pending edit requests (Admin/SuperAdmin only)
router.get('/edit-requests/pending', authenticateToken, async (req, res) => {
  try {
    const userRole = req.user.role;
    
    if (!['Admin', 'SuperAdmin'].includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const result = await pool.query(`
      SELECT 
        jer.*,
        j.title as job_title,
        u.name as requested_by_name,
        u.email as requested_by_email
      FROM job_edit_requests jer
      JOIN jobs_enhanced j ON jer.job_id = j.id
      JOIN users u ON jer.requested_by = u.id
      WHERE jer.status = 'pending'
      ORDER BY jer.created_at ASC
    `);

    res.json({ success: true, requests: result.rows });
  } catch (error) {
    console.error('Error fetching pending edit requests:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Approve edit request (Admin/SuperAdmin only)
router.post('/edit-requests/:id/approve', authenticateToken, async (req, res) => {
  try {
    const requestId = req.params.id;
    const reviewerId = req.user.id;
    const userRole = req.user.role;
    const { review_notes } = req.body;

    if (!['Admin', 'SuperAdmin'].includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const requestResult = await pool.query(
      'SELECT * FROM job_edit_requests WHERE id = $1',
      [requestId]
    );

    if (requestResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Edit request not found' });
    }

    const editRequest = requestResult.rows[0];

    if (editRequest.status !== 'pending') {
      return res.status(400).json({ success: false, error: 'Request already processed' });
    }

    // Apply changes to job
    const changes = editRequest.changes_json;
    const updateFields = [];
    const updateValues = [];
    let paramIndex = 1;

    Object.keys(changes).forEach(key => {
      updateFields.push(`${key} = $${paramIndex}`);
      updateValues.push(changes[key]);
      paramIndex++;
    });

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    updateValues.push(editRequest.job_id);

    await pool.query(
      `UPDATE jobs_enhanced SET ${updateFields.join(', ')} WHERE id = $${paramIndex}`,
      updateValues
    );

    await pool.query(
      `UPDATE job_edit_requests 
       SET status = 'approved', reviewed_by = $1, reviewed_at = CURRENT_TIMESTAMP, review_notes = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [reviewerId, review_notes, requestId]
    );

    await logAudit(reviewerId, req.user.name, 'JOB_EDIT_APPROVED', `Approved edit request ${requestId} for job ${editRequest.job_id}`, 'job', editRequest.job_id, req);

    res.json({ success: true, message: 'Edit request approved and changes applied' });
  } catch (error) {
    console.error('Error approving edit request:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Reject edit request (Admin/SuperAdmin only)
router.post('/edit-requests/:id/reject', authenticateToken, async (req, res) => {
  try {
    const requestId = req.params.id;
    const reviewerId = req.user.id;
    const userRole = req.user.role;
    const { review_notes } = req.body;

    if (!['Admin', 'SuperAdmin'].includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const requestResult = await pool.query(
      'SELECT * FROM job_edit_requests WHERE id = $1',
      [requestId]
    );

    if (requestResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Edit request not found' });
    }

    const editRequest = requestResult.rows[0];

    if (editRequest.status !== 'pending') {
      return res.status(400).json({ success: false, error: 'Request already processed' });
    }

    await pool.query(
      `UPDATE job_edit_requests 
       SET status = 'rejected', reviewed_by = $1, reviewed_at = CURRENT_TIMESTAMP, review_notes = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [reviewerId, review_notes, requestId]
    );

    await logAudit(reviewerId, req.user.name, 'JOB_EDIT_REJECTED', `Rejected edit request ${requestId} for job ${editRequest.job_id}`, 'job', editRequest.job_id, req);

    res.json({ success: true, message: 'Edit request rejected' });
  } catch (error) {
    console.error('Error rejecting edit request:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Update job cover image
router.patch('/update-image/:id', authenticateToken, async (req, res) => {
  try {
    const jobId = req.params.id;
    const { selected_image, cover_image_id } = req.body;

    if (!selected_image) {
      return res.status(400).json({ success: false, error: 'selected_image is required' });
    }

    await pool.query(
      'UPDATE jobs_enhanced SET selected_image = $1, cover_image_id = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      [selected_image, cover_image_id || null, jobId]
    );

    await logAudit(req.user.id, req.user.name, 'JOB_IMAGE_UPDATED', `Updated cover image for job ID: ${jobId}`, 'job', jobId, req);

    res.json({ success: true, message: 'Image updated successfully' });
  } catch (error) {
    console.error('Error updating job image:', error);
    res.status(500).json({ success: false, error: 'Failed to update job image' });
  }
});

// Direct update job (used by Admin/SuperAdmin - no approval needed)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const changes = req.body;
    const userId = req.user.id;
    const userName = req.user.name || req.user.email || 'Unknown';
    const userRole = req.user.role;

    // All authenticated roles can submit updates — approval routing is handled on the frontend
    const roleLC = (userRole || '').toLowerCase();
    if (!['admin', 'superadmin', 'hr', 'recruiter', 'sales', 'interviewer'].includes(roleLC)) {
      return res.status(403).json({ 
        success: false, 
        error: 'You do not have permission to update jobs' 
      });
    }

    // Prepare arrays
    const skillsArray = Array.isArray(changes.skills) ? changes.skills :
      (typeof changes.skills === 'string' ? changes.skills.split(',').map(s => s.trim()) : []);

    const locationsArray = Array.isArray(changes.locations) ? changes.locations :
      (typeof changes.locations === 'string' ? changes.locations.split(',').map(s => s.trim()) : []);

    const requirementsArray = Array.isArray(changes.requirements) ? changes.requirements :
      (typeof changes.requirements === 'string' ? [changes.requirements] : []);

    // Extract salary values
    const minSalary = changes.salary ? changes.salary.min : (changes.min_salary || changes.minSalary || null);
    const maxSalary = changes.salary ? changes.salary.max : (changes.max_salary || changes.maxSalary || null);
    const showSalary = changes.salary ? changes.salary.showToCandidate : (changes.show_salary_to_candidate ?? changes.showSalaryToCandidate ?? true);

    // Update the job — $16 is now the WHERE id, primary_recruiter_id removed
    const result = await pool.query(`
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
        requirements = COALESCE($16, requirements),
        education = COALESCE($17, education),
        education_qualifications = COALESCE($19, education_qualifications),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $18
      RETURNING id
    `, [
      changes.title || null,
      changes.type || changes.job_type || null,
      changes.domain || changes.job_domain || null,
      locationsArray.length > 0 ? locationsArray : null,
      minSalary,
      maxSalary,
      skillsArray.length > 0 ? skillsArray : null,
      changes.description || null,
      changes.modeOfJob || changes.mode_of_job || null,
      changes.minExperience || changes.min_experience || null,
      changes.maxExperience || changes.max_experience || null,
      showSalary,
      changes.registrationOpeningDate || changes.registration_opening_date || null,
      changes.registrationClosingDate || changes.registration_closing_date || null,
      changes.numberOfOpenings || changes.no_of_openings || null,
      requirementsArray.length > 0 ? requirementsArray : null,
      changes.education || null,
      id,
      Array.isArray(changes.education_qualifications) ? changes.education_qualifications : (changes.education ? [changes.education] : null)
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    await logAudit(userId, userName, 'JOB_UPDATED', `Job ID ${id} updated by ${userName}`, 'job', id, req);

    // Emit realtime event
    try {
      const jobRow = await pool.query('SELECT account_id FROM jobs_enhanced WHERE id = $1', [id]);
      emit('job_updated', { accountId: jobRow.rows[0]?.account_id || null, jobId: id });
    } catch (_) {}

    res.json({
      success: true,
      message: 'Job updated successfully',
      jobId: id
    });
  } catch (error) {
    console.error('Error updating job:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Get stats (user-specific if authenticated)
router.get('/stats', (req, res, next) => {
  // Try to authenticate, but don't fail if no token
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token) {
    authenticateToken(req, res, next);
  } else {
    next();
  }
}, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    let result;

    if (req.user) {
      // Authenticated: scope stats to jobs in the user's assigned accounts
      const userId = req.user.adminId || req.user.id;
      const userRole = req.user.role;

      // SuperAdmin sees everything
      if (userRole === 'SuperAdmin') {
        let query, params = [];
        if (startDate && endDate) {
          query = `
            SELECT
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
              COUNT(DISTINCT ja.candidate_id) as active_candidates,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= $1 AND ja.applied_at < $2::date + 1 THEN ja.candidate_id END) as filtered_candidates,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
            FROM jobs_enhanced j
            LEFT JOIN job_applications ja ON ja.job_id = j.id
          `;
          params = [startDate, endDate];
        } else {
          query = `
            SELECT
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
              COUNT(DISTINCT ja.candidate_id) as active_candidates,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
            FROM jobs_enhanced j
            LEFT JOIN job_applications ja ON ja.job_id = j.id
          `;
        }
        result = await pool.query(query, params);
      } else {
        // Non-SuperAdmin: scope to jobs in their assigned accounts
        let query, params = [];
        if (startDate && endDate) {
          query = `
            SELECT
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
              COUNT(DISTINCT ja.candidate_id) as active_candidates,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= $2 AND ja.applied_at < $3::date + 1 THEN ja.candidate_id END) as filtered_candidates,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
            FROM account_users au
            JOIN accounts a ON au.account_id = a.account_id
            LEFT JOIN jobs_enhanced j ON j.account_id = a.account_id
            LEFT JOIN job_applications ja ON ja.job_id = j.id
            WHERE au.user_id = $1
          `;
          params = [userId, startDate, endDate];
        } else {
          query = `
            SELECT
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
              COUNT(DISTINCT ja.candidate_id) as active_candidates,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
              COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
              COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
            FROM account_users au
            JOIN accounts a ON au.account_id = a.account_id
            LEFT JOIN jobs_enhanced j ON j.account_id = a.account_id
            LEFT JOIN job_applications ja ON ja.job_id = j.id
            WHERE au.user_id = $1
          `;
          params = [userId];
        }
        result = await pool.query(query, params);
      }
    } else {
      // Unauthenticated: global stats
      let query, params = [];
      if (startDate && endDate) {
        query = `
          SELECT
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
            COUNT(DISTINCT CASE WHEN ja.applied_at >= $1 AND ja.applied_at < $2::date + 1 THEN ja.candidate_id END) as active_candidates,
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
            COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
            COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
          FROM jobs_enhanced j
          LEFT JOIN job_applications ja ON ja.job_id = j.id
        `;
        params = [startDate, endDate];
      } else {
        query = `
          SELECT
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') THEN j.id END) as active_jobs,
            COUNT(DISTINCT ja.candidate_id) as active_candidates,
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '7 days' THEN j.id END) as jobs_last_7_days,
            COUNT(DISTINCT CASE WHEN j.status IN ('Published', 'active') AND j.created_at >= NOW() - INTERVAL '14 days' AND j.created_at < NOW() - INTERVAL '7 days' THEN j.id END) as jobs_previous_7_days,
            COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_last_7_days,
            COUNT(DISTINCT CASE WHEN ja.applied_at >= NOW() - INTERVAL '14 days' AND ja.applied_at < NOW() - INTERVAL '7 days' THEN ja.candidate_id END) as candidates_previous_7_days
          FROM jobs_enhanced j
          LEFT JOIN job_applications ja ON ja.job_id = j.id
        `;
      }
      result = await pool.query(query, params);
    }

    const stats = result.rows[0];
    const jobs_change = parseInt(stats.jobs_last_7_days) - parseInt(stats.jobs_previous_7_days);
    const candidates_change = parseInt(stats.candidates_last_7_days) - parseInt(stats.candidates_previous_7_days);

    res.json({
      active_jobs: parseInt(stats.active_jobs) || 0,
      active_candidates: parseInt(stats.filtered_candidates || stats.active_candidates) || 0,
      jobs_change,
      candidates_change
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all jobs (Role-based access)
router.get('/list', authenticateToken, async (req, res) => {
  try {
    // Pagination parameters
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 9;
    const offset = (page - 1) * limit;

    let query = `
      SELECT 
        j.*,
        a.account_name,
        ad.name as created_by_user_name,
        COUNT(DISTINCT ja.candidate_id) as application_count
      FROM jobs_enhanced j
      LEFT JOIN accounts a ON j.account_id = a.account_id
      LEFT JOIN users ad ON j.created_by_user_id = ad.id
      LEFT JOIN job_applications ja ON ja.job_id = j.id
      WHERE j.status NOT IN ('rejected', 'deleted')
    `;

    const params = [];

    // Role-based filtering
    const userRole = req.user.role || '';
    const isSuperAdmin = ['SuperAdmin', 'superadmin'].includes(userRole);
    const isInterviewer = ['Interviewer', 'interviewer'].includes(userRole);
    const userId = req.user.id || req.user.adminId;

    if (isSuperAdmin) {
      // SuperAdmin sees all jobs — no filter
    } else if (isInterviewer) {
      // Interviewers only see jobs where they appear in team_assignments
      query += ` AND (j.team_assignments)::text LIKE $1 `;
      params.push(`%"${userId}"%`);
    } else {
      // All other roles (Admin, Recruiter, Sales, HR) see jobs from their assigned accounts
      query += ` AND j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $${params.length + 1}) `;
      params.push(userId);
    }

    query += ` GROUP BY j.id, a.account_name, ad.name`;
    query += ` ORDER BY j.created_at DESC`;

    // Get total count for pagination (remove GROUP BY and ORDER BY for accurate count)
    const countQuery = query
      .replace(/SELECT[\s\S]*?FROM/, 'SELECT COUNT(DISTINCT j.id) as total FROM')
      .replace(/ GROUP BY[^]*?(?= ORDER BY| LIMIT|$)/, '')
      .replace(/ ORDER BY[^]*?(?= LIMIT|$)/, '');
    const countResult = await pool.query(countQuery, params);
    const totalJobs = parseInt(countResult.rows[0]?.total) || 0;
    const totalPages = Math.ceil(totalJobs / limit);

    // Add pagination
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Map to expected format + refresh image URLs
    const jobs = await Promise.all(result.rows.map(async job => ({
      job_id: job.id,
      job_title: job.title,
      company: job.company || 'FluidJobs.ai',
      job_type: job.job_type,
      job_domain: job.job_domain,
      locations: job.locations,
      mode_of_job: job.mode_of_job,
      min_experience: job.min_experience,
      max_experience: job.max_experience,
      min_salary: job.min_salary,
      max_salary: job.max_salary,
      show_salary_to_candidate: job.show_salary_to_candidate,
      skills: job.skills || [],
      job_description: job.description,
      selected_image: await getFreshImageUrl(job.selected_image),
      jd_attachment_name: job.jd_attachment_name,
      registration_opening_date: job.registration_opening_date,
      registration_closing_date: job.registration_closing_date,
      number_of_openings: job.no_of_openings,
      status: job.status,
      created_at: job.created_at,
      account_name: job.account_name,
      created_by_user_name: job.created_by_user_name,
      application_count: parseInt(job.application_count) || 0,
      workplace: job.mode_of_job || job.job_type
    })));

    res.json({ 
      success: true, 
      jobs,
      pagination: {
        currentPage: page,
        totalPages,
        totalJobs,
        limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    console.error('Error fetching jobs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all accounts (MUST be before /:id route)
router.get('/accounts', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM accounts ORDER BY account_name');
    res.json({ success: true, accounts: result.rows });
  } catch (error) {
    console.error('Error fetching accounts:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all jobs with attachments
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        j.*,
        COUNT(ja.id) as attachment_count
      FROM jobs_enhanced j
      LEFT JOIN job_attachments ja ON j.id = ja.job_id
      WHERE j.status ILIKE 'Published'
      GROUP BY j.id
      ORDER BY j.created_at DESC;
    `);

    const jobs = result.rows.map(job => ({
      id: job.id.toString(),
      title: job.title,
      company: job.company || 'FluidJobs.ai',
      jobType: job.job_type,
      ctc: job.min_salary && job.max_salary ?
        `₹${(job.min_salary / 100000).toFixed(1)}L - ₹${(job.max_salary / 100000).toFixed(1)}L` :
        'Competitive',
      industry: job.job_domain,
      location: Array.isArray(job.locations) ? job.locations.join(', ') : job.locations || 'Remote',
      description: job.description,
      skills: Array.isArray(job.skills) ? job.skills : [],
      postedDate: new Date(job.created_at || job.posted_date).toLocaleDateString(),
      isEligible: true,
      registrationDeadline: job.registration_closing_date ? new Date(job.registration_closing_date).toLocaleDateString() : null,
      attachmentCount: parseInt(job.attachment_count) || 0,
      // Additional fields from job creation form
      modeOfJob: job.mode_of_job,
      noOfOpenings: job.no_of_openings,
      minExperience: job.min_experience,
      maxExperience: job.max_experience,
      experienceRange: job.min_experience && job.max_experience ? `${job.min_experience}-${job.max_experience} years` : null,
      selectedImage: job.selected_image,
      showSalaryToCandidate: job.show_salary_to_candidate,
      registrationOpeningDate: job.registration_opening_date,
      registrationClosingDate: job.registration_closing_date,
      minSalary: job.min_salary,
      maxSalary: job.max_salary
    }));

    res.json(jobs);
  } catch (error) {
    console.error('Error fetching jobs:', error);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

// Get published jobs for candidates
router.get('/published', async (req, res) => {
  try {
    console.log('[PUBLISHED JOBS] Fetching published jobs...');
    
    const result = await pool.query(`
      SELECT 
        j.id,
        j.title,
        j.company,
        j.job_type,
        j.job_domain,
        j.locations,
        j.mode_of_job,
        j.min_experience,
        j.max_experience,
        j.min_salary,
        j.max_salary,
        j.show_salary_to_candidate,
        j.skills,
        j.description,
        j.selected_image,
        j.created_at,
        j.registration_opening_date,
        j.registration_closing_date,
        j.no_of_openings,
        j.status
      FROM jobs_enhanced j
      WHERE j.status ILIKE 'Published'
    `);

    console.log(`[PUBLISHED JOBS] Found ${result.rows.length} published jobs`);
    if (result.rows.length > 0) {
      console.log('[PUBLISHED JOBS] Job IDs and statuses:', result.rows.map(j => ({ id: j.id, title: j.title, status: j.status })));
    }

    const jobs = await Promise.all(result.rows.map(async job => ({
      id: job.id.toString(),
      title: job.title,
      company: job.company || 'FluidJobs.ai',
      jobType: job.job_type,
      ctc: job.min_salary && job.max_salary ?
        `₹${(job.min_salary / 100000).toFixed(1)}L - ₹${(job.max_salary / 100000).toFixed(1)}L` :
        'Competitive',
      industry: job.job_domain,
      location: Array.isArray(job.locations) ? job.locations.join(', ') : job.locations || 'Remote',
      description: job.description,
      skills: Array.isArray(job.skills) ? job.skills : [],
      postedDate: new Date(job.created_at).toLocaleDateString(),
      modeOfJob: job.mode_of_job,
      noOfOpenings: job.no_of_openings,
      minExperience: job.min_experience,
      maxExperience: job.max_experience,
      experienceRange: job.min_experience && job.max_experience ? `${job.min_experience}-${job.max_experience} years` : null,
      selectedImage: await getFreshImageUrl(job.selected_image),
      showSalaryToCandidate: job.show_salary_to_candidate,
      registrationOpeningDate: job.registration_opening_date,
      registrationClosingDate: job.registration_closing_date,
      minSalary: job.min_salary,
      maxSalary: job.max_salary
    })));

    // Cache at Vercel/CDN edge for 60s, serve stale for 5min while revalidating
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, jobs });
  } catch (error) {
    console.error('Error fetching published jobs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get active jobs for admin dashboard
router.get('/active', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.adminId || req.user.id;
    const isSuperAdmin = req.user.role === 'SuperAdmin' || req.user.role === 'superadmin';

    let query = `
      SELECT 
        j.id,
        j.title,
        j.status,
        j.created_at
      FROM jobs_enhanced j
      WHERE (j.status ILIKE 'published' OR j.status ILIKE 'active')
    `;

    const params = [];

    // Filter by assigned accounts for non-SuperAdmin users
    if (!isSuperAdmin) {
      query += ` AND j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $1)`;
      params.push(userId);
    }

    query += ` ORDER BY j.created_at DESC`;

    const result = await pool.query(query, params);

    res.json({ success: true, jobs: result.rows });
  } catch (error) {
    console.error('Error fetching active jobs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get images already used by jobs for a given account (to prevent duplicate image use)
router.get('/account-used-images', async (req, res) => {
  try {
    const { account_id } = req.query;
    if (!account_id) return res.json({ usedImages: [] });
    const result = await pool.query(
      `SELECT selected_image FROM jobs_enhanced WHERE account_id = $1 AND selected_image IS NOT NULL AND selected_image != ''`,
      [account_id]
    );
    res.json({ usedImages: result.rows.map(r => r.selected_image) });
  } catch (error) {
    res.status(500).json({ usedImages: [] });
  }
});

// Get paused jobs for admin dashboard
router.get('/paused', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.adminId || req.user.id;
    const isSuperAdmin = ['superadmin', 'SuperAdmin'].includes(req.user.role);

    let query = `
      SELECT j.id, j.title, j.status, j.created_at, j.status_reason
      FROM jobs_enhanced j
      WHERE j.status ILIKE 'paused'
    `;
    const params = [];
    if (!isSuperAdmin) {
      query += ` AND j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $1)`;
      params.push(userId);
    }
    query += ` ORDER BY j.created_at DESC`;
    const result = await pool.query(query, params);
    res.json({ success: true, jobs: result.rows });
  } catch (error) {
    console.error('Error fetching paused jobs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get closed jobs for admin dashboard
router.get('/closed', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.adminId || req.user.id;
    const isSuperAdmin = req.user.role === 'SuperAdmin' || req.user.role === 'superadmin';

    let query = `
      SELECT 
        j.id,
        j.title,
        j.status,
        j.created_at,
        j.unpublish_reason
      FROM jobs_enhanced j
      WHERE j.status IN ('closed', 'unpublished', 'rejected', 'Closed')
    `;

    const params = [];

    // Filter by assigned accounts for non-SuperAdmin users
    if (!isSuperAdmin) {
      query += ` AND j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $1)`;
      params.push(userId);
    }

    query += ` ORDER BY j.created_at DESC`;

    const result = await pool.query(query, params);

    res.json({ success: true, jobs: result.rows });
  } catch (error) {
    console.error('Error fetching closed jobs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Check if job title already exists (MUST be before /:id route)
router.get('/check-title', async (req, res) => {
  try {
    const { title, exclude_job_id } = req.query;
    
    if (!title) {
      return res.status(400).json({ error: 'Title is required' });
    }

    let query = 'SELECT id, title FROM jobs_enhanced WHERE LOWER(TRIM(title)) = LOWER(TRIM($1))';
    const params = [title];

    if (exclude_job_id) {
      query += ' AND id != $2';
      params.push(exclude_job_id);
    }

    const result = await pool.query(query, params);
    
    res.json({
      success: true,
      exists: result.rows.length > 0,
      jobs: result.rows
    });
  } catch (error) {
    console.error('Error checking job title:', error);
    res.status(500).json({ error: 'Failed to check job title' });
  }
});

// Get job activity log
router.get('/:id/activity', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(`
      SELECT jal.*, u.name as performed_by_name
      FROM job_activity_log jal
      LEFT JOIN users u ON jal.performed_by = u.id
      WHERE jal.job_id = $1
      ORDER BY jal.created_at DESC
    `, [id]);

    // Map to camelCase for frontend
    const activity = result.rows.map(r => ({
      id: r.id,
      action: r.action,
      performedBy: r.performed_by_name || 'System',
      reason: r.reason,
      createdAt: r.created_at,
    }));
    
    res.json({ success: true, activity });
  } catch (error) {
    console.error('Error fetching job activity:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── PATCH /:id/status — Pause, Close, or Reactivate a job ────────────────────
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;
    const userId = req.user?.id || req.user?.adminId;
    const userRole = (req.user?.role || '').toLowerCase();

    console.log(`[STATUS UPDATE] Job ${id}: Requested status change to "${status}" by user ${userId} (${userRole})`);

    // Only admin, superadmin, hr can change status
    const allowed = ['admin', 'superadmin', 'hr'];
    if (!allowed.includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Only Admin, SuperAdmin, or HR can change job status.' });
    }

    if (!status) {
      return res.status(400).json({ success: false, error: 'status is required' });
    }

    // Validate allowed transitions
    const jobRes = await pool.query(`SELECT status FROM jobs_enhanced WHERE id = $1`, [id]);
    if (jobRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    const currentStatus = (jobRes.rows[0].status || '').toLowerCase();
    const newStatus = status.toLowerCase();

    console.log(`[STATUS UPDATE] Job ${id}: Current status="${currentStatus}", New status="${newStatus}"`);

    // Closed jobs cannot be changed
    if (currentStatus === 'closed') {
      return res.status(400).json({ success: false, error: 'Closed jobs cannot be reactivated or changed.' });
    }

    // Determine the canonical stored status value
    // We store: 'Published' (active/visible), 'Paused', 'Closed'
    let storedStatus;
    let actionLabel;
    if (newStatus === 'active' || newStatus === 'published') {
      storedStatus = 'Published';
      actionLabel = 'Re-activated';
    } else if (newStatus === 'paused') {
      storedStatus = 'Paused';
      actionLabel = 'Paused';
    } else if (newStatus === 'closed') {
      storedStatus = 'Closed';
      actionLabel = 'Closed';
    } else {
      return res.status(400).json({ success: false, error: `Invalid status: ${status}` });
    }

    // Require reason for pause and close
    if ((storedStatus === 'Paused' || storedStatus === 'Closed') && !reason?.trim()) {
      return res.status(400).json({ success: false, error: 'A reason is required when pausing or closing a job.' });
    }

    // Update the job status
    const updateResult = await pool.query(
      `UPDATE jobs_enhanced
       SET status = $1,
           status_reason = $2,
           status_updated_at = NOW(),
           status_updated_by = $3
       WHERE id = $4
       RETURNING id, status`,
      [storedStatus, reason || null, userId, id]
    );

    console.log(`[STATUS UPDATE] Job ${id}: Database updated successfully. New status="${updateResult.rows[0]?.status}"`);

    // Log to job_activity_log
    await pool.query(
      `INSERT INTO job_activity_log (job_id, action, performed_by, reason, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [id, actionLabel, userId, reason || null]
    );

    console.log(`[STATUS UPDATE] Job ${id}: Activity log created. Action="${actionLabel}"`);

    res.json({ success: true, status: storedStatus, message: `Job ${actionLabel.toLowerCase()} successfully.` });
  } catch (error) {
    console.error('[status] Error:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── POST /bulk-actions — Bulk update job statuses ────────────────────
router.post('/bulk-actions', authenticateToken, async (req, res) => {
  try {
    const { jobIds, action, reason } = req.body;
    const userId = req.user?.id || req.user?.adminId;
    const userName = req.user?.name || req.user?.email || 'Unknown';
    const userRole = (req.user?.role || '').toLowerCase();

    console.log(`[BULK ACTION] User ${userId} (${userRole}) requested "${action}" on ${jobIds?.length} jobs`);

    // Only admin, superadmin, hr can perform bulk actions
    const allowed = ['admin', 'superadmin', 'hr'];
    if (!allowed.includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Only Admin, SuperAdmin, or HR can perform bulk actions.' });
    }

    if (!jobIds || !Array.isArray(jobIds) || jobIds.length === 0) {
      return res.status(400).json({ success: false, error: 'jobIds array is required' });
    }

    if (!action || !['publish', 'pause', 'close'].includes(action.toLowerCase())) {
      return res.status(400).json({ success: false, error: 'Invalid action. Must be publish, pause, or close.' });
    }

    // Map action to status
    let storedStatus;
    let actionLabel;
    if (action.toLowerCase() === 'publish') {
      storedStatus = 'Published';
      actionLabel = 'Published';
    } else if (action.toLowerCase() === 'pause') {
      storedStatus = 'Paused';
      actionLabel = 'Paused';
    } else if (action.toLowerCase() === 'close') {
      storedStatus = 'Closed';
      actionLabel = 'Closed';
    }

    // Require reason for pause and close
    if ((storedStatus === 'Paused' || storedStatus === 'Closed') && !reason?.trim()) {
      return res.status(400).json({ success: false, error: 'A reason is required when pausing or closing jobs.' });
    }

    // Update all jobs
    const updateResult = await pool.query(
      `UPDATE jobs_enhanced
       SET status = $1,
           status_reason = $2,
           status_updated_at = NOW(),
           status_updated_by = $3
       WHERE id = ANY($4::int[])
       RETURNING id`,
      [storedStatus, reason || null, userId, jobIds]
    );

    // Log activity for each job
    for (const jobId of jobIds) {
      await pool.query(
        `INSERT INTO job_activity_log (job_id, action, performed_by, reason, created_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [jobId, actionLabel, userId, reason || null]
      );
    }

    await logAudit(userId, userName, 'BULK_JOB_ACTION', `Bulk ${actionLabel} on ${updateResult.rowCount} jobs`, 'job', null, req);

    console.log(`[BULK ACTION] Successfully updated ${updateResult.rowCount} jobs to ${storedStatus}`);

    res.json({ 
      success: true, 
      message: `Successfully ${actionLabel.toLowerCase()} ${updateResult.rowCount} job(s)`,
      updatedCount: updateResult.rowCount
    });
  } catch (error) {
    console.error('[bulk-actions] Error:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── POST /:id/duplicate — Duplicate a job ────────────────────
router.post('/:id/duplicate', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?.adminId;
    const userName = req.user?.name || req.user?.email || 'Unknown';

    console.log(`[DUPLICATE JOB] User ${userId} duplicating job ${id}`);

    // Get the original job
    const jobResult = await pool.query('SELECT * FROM jobs_enhanced WHERE id = $1', [id]);
    if (jobResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    const originalJob = jobResult.rows[0];

    // Create duplicate with modified title
    const newTitle = `${originalJob.title} (Copy)`;

    const insertResult = await pool.query(`
      INSERT INTO jobs_enhanced (
        title, company, job_type, job_domain, locations, mode_of_job,
        min_experience, max_experience, min_salary, max_salary,
        show_salary_to_candidate, skills, description, selected_image,
        registration_opening_date, registration_closing_date, no_of_openings,
        requirements, education, account_id, created_by_user_id,
        status, interview_stages, hiring_process, team_assignments,
        created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, NOW(), NOW()
      ) RETURNING id
    `, [
      newTitle, originalJob.company, originalJob.job_type, originalJob.job_domain,
      originalJob.locations, originalJob.mode_of_job, originalJob.min_experience,
      originalJob.max_experience, originalJob.min_salary, originalJob.max_salary,
      originalJob.show_salary_to_candidate, originalJob.skills, originalJob.description,
      originalJob.selected_image, originalJob.registration_opening_date,
      originalJob.registration_closing_date, originalJob.no_of_openings,
      originalJob.requirements, originalJob.education, originalJob.account_id,
      userId, 'pending', originalJob.interview_stages,
      originalJob.hiring_process == null ? null : JSON.stringify(originalJob.hiring_process),
      originalJob.team_assignments
    ]);

    const newJobId = insertResult.rows[0].id;

    await logAudit(userId, userName, 'JOB_DUPLICATED', `Duplicated job ${id} to new job ${newJobId}`, 'job', newJobId, req);

    console.log(`[DUPLICATE JOB] Successfully created duplicate job ${newJobId}`);

    res.json({ 
      success: true, 
      message: 'Job duplicated successfully',
      newJobId
    });
  } catch (error) {
    console.error('[duplicate] Error:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── POST /:id/archive — Archive a job (soft delete) ────────────────────
router.post('/:id/archive', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user?.id || req.user?.adminId;
    const userName = req.user?.name || req.user?.email || 'Unknown';
    const userRole = (req.user?.role || '').toLowerCase();

    console.log(`[ARCHIVE JOB] User ${userId} (${userRole}) archiving job ${id}`);

    // Only admin, superadmin, hr can archive
    const allowed = ['admin', 'superadmin', 'hr'];
    if (!allowed.includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Only Admin, SuperAdmin, or HR can archive jobs.' });
    }

    // Update job to archived status
    const updateResult = await pool.query(
      `UPDATE jobs_enhanced
       SET status = 'archived',
           status_reason = $1,
           status_updated_at = NOW(),
           status_updated_by = $2,
           is_deleted = true
       WHERE id = $3
       RETURNING id`,
      [reason || 'Archived by user', userId, id]
    );

    if (updateResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    // Log activity
    await pool.query(
      `INSERT INTO job_activity_log (job_id, action, performed_by, reason, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [id, 'Archived', userId, reason || 'Archived by user']
    );

    await logAudit(userId, userName, 'JOB_ARCHIVED', `Archived job ${id}`, 'job', id, req);

    console.log(`[ARCHIVE JOB] Successfully archived job ${id}`);

    res.json({ 
      success: true, 
      message: 'Job archived successfully'
    });
  } catch (error) {
    console.error('[archive] Error:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── GET /:id/active-candidates-count — Count candidates in active pipeline stages ──
router.get('/:id/active-candidates-count', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT COUNT(*) as count
       FROM candidate_pipeline_stages
       WHERE job_id = $1
         AND current_stage NOT IN ('Rejected', 'Dropped', 'No Show', 'Joined', 'Selected')`,
      [id]
    );
    res.json({ success: true, count: parseInt(result.rows[0]?.count) || 0 });
  } catch (error) {
    console.error('[active-candidates-count] Error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update job stages (MUST be before /:id route)
router.patch('/update-stages/:id', authenticateToken, async (req, res) => {
  try {
    const jobId = req.params.id;
    // Accept both 'stages' and 'interview_stages' for compatibility
    const rawStages = req.body.stages || req.body.interview_stages;

    console.log('📝 Update stages request:', { jobId, rawStages, bodyKeys: Object.keys(req.body) });

    if (!rawStages || !Array.isArray(rawStages)) {
      console.log('❌ Invalid stages:', { rawStages, isArray: Array.isArray(rawStages) });
      return res.status(400).json({ error: 'Stages array is required' });
    }

    // Normalize: accept both plain strings and {name, ...} objects
    const stages = rawStages.map(s => (typeof s === 'string' ? s : (s.name || String(s)))).filter(Boolean);
    if (stages.length === 0) {
      return res.status(400).json({ error: 'A job must have at least one hiring stage' });
    }

    // interview_stages is a PostgreSQL ARRAY type, not JSONB
    // Convert to PostgreSQL array format
    await pool.query(
      `UPDATE jobs_enhanced SET interview_stages = $1, hiring_process = $2::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
      [stages, JSON.stringify(stages.map((name, i) => ({ id: `stage_${i}`, name, type: 'standard', order: i + 1, isMandatory: false, remarksRequired: false }))), jobId]
    );

    await logAudit(req.user.id, req.user.name, 'JOB_STAGES_UPDATED', `Updated stages for job ID: ${jobId}`, 'job', jobId, req);

    console.log('✅ Stages updated successfully for job', jobId);
    res.json({ success: true, message: 'Stages updated successfully' });
  } catch (error) {
    console.error('Error updating job stages:', error);
    res.status(500).json({ error: 'Failed to update job stages' });
  }
});

// ── PATCH /update-team-assignments/:id — Save team assignments for a job ──────
router.patch('/update-team-assignments/:id', authenticateToken, async (req, res) => {
  try {
    const jobId = req.params.id;
    const { team_assignments } = req.body;
    if (!team_assignments || typeof team_assignments !== 'object') {
      return res.status(400).json({ error: 'team_assignments object is required' });
    }
    await pool.query(
      `UPDATE jobs_enhanced SET team_assignments = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [JSON.stringify(team_assignments), jobId]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error updating team assignments:', error);
    res.status(500).json({ error: 'Failed to update team assignments' });
  }
});

// Get job by ID with attachments
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const jobResult = await pool.query(`
      SELECT * FROM jobs_enhanced WHERE id = $1;
    `, [id]);

    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobResult.rows[0];
    
    console.log(`[GET JOB] Job ${id}: status="${job.status}", title="${job.title}"`);

    // Get attachments - wrapped in try-catch to not break if table doesn't exist
    let attachments = [];
    try {
      const attachmentsResult = await pool.query(`
        SELECT id as attachment_id, file_name as original_name, file_url as file_path, file_type, uploaded_at
        FROM job_attachments 
        WHERE job_id = $1
        ORDER BY uploaded_at DESC;
      `, [id]);
      attachments = attachmentsResult.rows;
    } catch (attachmentError) {
      console.warn('Could not fetch job attachments:', attachmentError.message);
      // Continue without attachments
    }

    res.json({
      id: job.id.toString(),
      title: job.title,
      company: job.company || 'FluidJobs.ai',
      jobType: job.job_type,
      ctc: job.min_salary && job.max_salary ?
        `₹${(job.min_salary / 100000).toFixed(1)}L - ₹${(job.max_salary / 100000).toFixed(1)}L` :
        'Competitive',
      industry: job.job_domain,
      location: Array.isArray(job.locations) ? job.locations.join(', ') : job.locations,
      description: job.description,
      skills: Array.isArray(job.skills) ? job.skills : [],
      postedDate: new Date(job.created_at).toLocaleDateString(),
      // Additional fields from job creation form
      modeOfJob: job.mode_of_job,
      noOfOpenings: job.no_of_openings,
      minExperience: job.min_experience,
      maxExperience: job.max_experience,
      experienceRange: job.min_experience && job.max_experience ? `${job.min_experience}-${job.max_experience} years` : null,
      selectedImage: job.selected_image,
      showSalaryToCandidate: job.show_salary_to_candidate,
      registrationOpeningDate: job.registration_opening_date,
      registrationClosingDate: job.registration_closing_date,
      minSalary: job.min_salary,
      maxSalary: job.max_salary,
      // Legacy fields for backward compatibility
      type: job.job_type,
      salary: job.min_salary && job.max_salary ?
        `₹${(job.min_salary / 100000).toFixed(1)}L - ₹${(job.max_salary / 100000).toFixed(1)}L` :
        'Competitive',
      experience: `${job.min_experience}-${job.max_experience} years`,
      employmentType: job.job_type,
      salaryRange: job.min_salary && job.max_salary ?
        `Rs.${(job.min_salary / 100000).toFixed(1)}L-Rs.${(job.max_salary / 100000).toFixed(1)}L` :
        'Competitive',
      registration_opening_date: job.registration_opening_date,
      registration_closing_date: job.registration_closing_date,
      attachments: attachments,
      // Add all job fields for JobSettings
      job_domain: job.job_domain,
      job_type: job.job_type,
      // Ensure locations is always an array for frontend
      locations: (() => {
        if (Array.isArray(job.locations)) {
          return job.locations;
        }
        if (typeof job.locations === 'string') {
          // Handle PostgreSQL array format: {Mumbai,Delhi}
          return job.locations
            .replace(/[{}]/g, '')
            .split(',')
            .map(l => l.trim())
            .filter(Boolean);
        }
        return [];
      })(),
      mode_of_job: job.mode_of_job,
      min_experience: job.min_experience,
      max_experience: job.max_experience,
      min_salary: job.min_salary,
      max_salary: job.max_salary,
      show_salary_to_candidate: job.show_salary_to_candidate,
      no_of_openings: job.no_of_openings,
      requirements: job.requirements,
      status: job.status,
      status_reason: job.status_reason || null,
      team_assignments: job.team_assignments || {},
      assigned_recruiters: job.assigned_recruiters || [],
      cover_image_id: job.cover_image_id || null,
      account_id: job.account_id || null,
      primary_recruiter_id: job.primary_recruiter_id || null,
      education: job.education || null,
      education_qualifications: Array.isArray(job.education_qualifications) ? job.education_qualifications : [],
      // Resolve interview_stages: prefer TEXT[] column, fall back to hiring_process JSONB
      interview_stages: (() => {
        if (Array.isArray(job.interview_stages) && job.interview_stages.length > 0) {
          return job.interview_stages;
        }
        if (Array.isArray(job.hiring_process) && job.hiring_process.length > 0) {
          return job.hiring_process.map(s => (typeof s === 'string' ? s : s.name)).filter(Boolean);
        }
        return [];
      })(),
      hiring_process: job.hiring_process || null,
      stages: (() => {
        const src = (Array.isArray(job.interview_stages) && job.interview_stages.length > 0)
          ? job.interview_stages
          : (Array.isArray(job.hiring_process) ? job.hiring_process.map(s => (typeof s === 'string' ? s : s.name)) : []);
        return src.filter(Boolean).map(s => ({ name: s }));
      })()
    });
  } catch (error) {
    console.error('Error fetching job:', error);
    res.status(500).json({ error: 'Failed to fetch job' });
  }
});

// Save job draft
router.post('/draft', async (req, res) => {
  try {
    const { userId, currentStep, jobData } = req.body;

    // Check if draft exists
    const existing = await pool.query('SELECT draft_id FROM job_drafts WHERE user_id = $1', [userId]);

    if (existing.rows.length > 0) {
      // Update existing draft
      const result = await pool.query(`
        UPDATE job_drafts SET
          job_title = $1, job_domain = $2, job_type = $3, locations = $4,
          mode_of_job = $5, min_experience = $6, max_experience = $7, skills = $8,
          min_salary = $9, max_salary = $10, show_salary_to_candidate = $11,
          job_description = $12, selected_image = $13, eligible_courses = $14,
          eligibility_criteria = $15, selection_process = $16, other_details = $17,
          registration_schedule = $18, registration_opening_date = $19, registration_closing_date = $20,
          about_organisation = $21, website = $22, industry = $23, organisation_size = $24, 
          contact_person = $25, job_close_days = $26, current_step = $27, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $28
        RETURNING draft_id;
      `, [
        jobData.job_title, jobData.job_domain, jobData.job_type, jobData.locations,
        jobData.mode_of_job, jobData.min_experience, jobData.max_experience, jobData.skills,
        jobData.min_salary, jobData.max_salary, jobData.show_salary_to_candidate,
        jobData.job_description, jobData.selected_image, jobData.eligible_courses,
        jobData.eligibility_criteria, jobData.selection_process, jobData.other_details,
        jobData.registration_schedule, jobData.registration_opening_date, jobData.registration_closing_date,
        jobData.about_organisation, jobData.website, jobData.industry, jobData.organisation_size,
        jobData.contact_person, jobData.job_close_days, currentStep, userId
      ]);

      res.json({ success: true, draftId: result.rows[0].draft_id });
    } else {
      // Create new draft
      const result = await pool.query(`
        INSERT INTO job_drafts (
          user_id, job_title, job_domain, job_type, locations, mode_of_job,
          min_experience, max_experience, skills, min_salary, max_salary,
          show_salary_to_candidate, job_description, selected_image,
          eligible_courses, eligibility_criteria, selection_process, other_details,
          registration_schedule, registration_opening_date, registration_closing_date,
          about_organisation, website, industry, organisation_size, contact_person, 
          job_close_days, current_step
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
        RETURNING draft_id;
      `, [
        userId, jobData.job_title, jobData.job_domain, jobData.job_type, jobData.locations,
        jobData.mode_of_job, jobData.min_experience, jobData.max_experience, jobData.skills,
        jobData.min_salary, jobData.max_salary, jobData.show_salary_to_candidate,
        jobData.job_description, jobData.selected_image, jobData.eligible_courses,
        jobData.eligibility_criteria, jobData.selection_process, jobData.other_details,
        jobData.registration_schedule, jobData.registration_opening_date, jobData.registration_closing_date,
        jobData.about_organisation, jobData.website, jobData.industry, jobData.organisation_size,
        jobData.contact_person, jobData.job_close_days, currentStep
      ]);

      res.json({ success: true, draftId: result.rows[0].draft_id });
    }
  } catch (error) {
    console.error('Error saving draft:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get job draft
router.get('/draft/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const result = await pool.query('SELECT * FROM job_drafts WHERE user_id = $1', [userId]);

    if (result.rows.length > 0) {
      res.json({ success: true, draft: result.rows[0] });
    } else {
      res.json({ success: true, draft: null });
    }
  } catch (error) {
    console.error('Error fetching draft:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Upload JD file to MinIO
router.post('/upload-jd', upload.single('jdFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }
    const fileUrl = await uploadJdToMinio(req.file);
    console.log('✅ JD uploaded to MinIO:', fileUrl);
    await logAudit(req.body.userId, req.body.userName || 'User', 'FILE_UPLOAD', `Uploaded JD file: ${req.file.originalname}`, 'file', null, req);
    res.json({ success: true, filename: fileUrl, originalName: req.file.originalname });
  } catch (error) {
    console.error('Error uploading JD:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Extract text from PDF and generate job description using Sarvam AI
router.post('/generate-jd-from-pdf', upload.single('jdFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    console.log('📄 Processing PDF:', req.file.originalname, 'Size:', req.file.size, 'bytes');

    if (!req.file.buffer || req.file.buffer.length === 0) {
      return res.status(400).json({ success: false, error: 'File buffer is empty' });
    }

    // Extract text from PDF
    let pdfData;
    try {
      pdfData = await pdfParse(req.file.buffer);
    } catch (pdfError) {
      console.error('❌ PDF parsing error:', pdfError);
      return res.status(400).json({ 
        success: false, 
        error: 'Failed to parse PDF. The file may be corrupted or password-protected.' 
      });
    }

    const extractedText = pdfData.text;
    console.log('📄 Extracted text length:', extractedText.length);

    if (!extractedText || extractedText.trim().length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'No text could be extracted from the PDF. The file may be image-based or empty.' 
      });
    }

    // Salary appears only when "Show CTC to candidates" is on; a missing value counts as hidden
    const showSalary = String(req.body.show_salary_to_candidate) === 'true';

    // Use Sarvam AI to format the extracted text into a proper JD
    const SARVAM_API_KEY = process.env.SARVAM_API_KEY;
    const SARVAM_API_URL = 'https://api.sarvam.ai/v1/chat/completions';

    if (!SARVAM_API_KEY) {
      // No AI key — return raw extracted text as-is
      console.log('⚠️ Sarvam API not configured, returning raw extracted text');
      return res.json({ success: true, jobDescription: showSalary ? extractedText : stripSalary(extractedText) });
    }

    const prompt = `You are an expert HR professional. The following text was extracted from a Job Description PDF. 
Convert it into a clean, well-structured HTML job description suitable for a rich text editor.

RULES:
- Use HTML tags: <h3>, <p>, <ul>, <li>, <strong>
- Do NOT use markdown or code blocks
- Structure with sections: Position Overview, Roles and Responsibilities, Requirements, Skills
- Remove any headers/footers/page numbers from the extracted text
- Keep the content professional and concise
- Do NOT add any company "About Us" section
- ${showSalary
  ? 'If the text states a salary, CTC or stipend, include it exactly as stated in a <h3>Compensation</h3> section. If it does not, leave that section out'
  : 'The salary is confidential. Leave out every salary, CTC, stipend or pay figure, and do NOT include a Compensation section. Put any other benefits under <h3>Benefits</h3>'}

Extracted Text:
${extractedText.slice(0, 6000)}

Return ONLY the HTML content, nothing else.`;

    const sarvamRes = await axios.post(
      SARVAM_API_URL,
      {
        model: 'sarvam-105b',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        // sarvam-105b spends thousands of tokens reasoning before it answers; 3000 cut the HTML off or left none
        max_tokens: 12000
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SARVAM_API_KEY}`
        },
        timeout: 120000
      }
    );

    const choice = sarvamRes.data?.choices?.[0];
    let generatedDescription = choice?.message?.content || '';
    if (!generatedDescription.trim() || choice.finish_reason === 'length') {
      console.error('/generate-jd-from-pdf: empty or cut-off answer', choice?.finish_reason, sarvamRes.data?.usage);
      return res.status(502).json({ success: false, error: 'The AI did not return a complete job description. Please try again.' });
    }
    // Strip any accidental markdown code fences
    generatedDescription = generatedDescription.replace(/```html/gi, '').replace(/```/g, '').trim();
    if (!showSalary) generatedDescription = stripSalary(generatedDescription);

    console.log('✅ Job description generated via Sarvam AI');

    res.json({ success: true, jobDescription: generatedDescription });

  } catch (error) {
    console.error('❌ Error generating JD from PDF:', error?.response?.data || error.message);
    res.status(500).json({ 
      success: false, 
      error: error.message || 'Failed to process PDF' 
    });
  }
});

// Update job status (publish/unpublish)
router.put('/update-status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, unpublish_reason } = req.body;

    await pool.query(
      'UPDATE jobs_enhanced SET status = $1, unpublish_reason = $2 WHERE id = $3',
      [status, unpublish_reason, id]
    );

    res.json({
      success: true,
      message: 'Job status updated successfully'
    });
  } catch (error) {
    console.error('Error updating job status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update job
router.put('/update/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const jobData = req.body;

    // Convert skills to array if it's a string
    const skillsArray = Array.isArray(jobData.skills) ? jobData.skills : [jobData.skills];

    // Convert locations to array if it's a string
    let locationsArray;
    if (Array.isArray(jobData.locations)) {
      locationsArray = jobData.locations;
    } else if (typeof jobData.locations === 'string') {
      // Split by comma and trim whitespace
      locationsArray = jobData.locations.split(',').map(loc => loc.trim());
    } else {
      locationsArray = [jobData.locations];
    }

    const result = await pool.query(`
      UPDATE jobs_enhanced SET
        title = $1,
        job_type = $2,
        job_domain = $3,
        locations = $4,
        min_salary = $5,
        max_salary = $6,
        skills = $7,
        description = $8,
        mode_of_job = $9,
        min_experience = $10,
        max_experience = $11,
        show_salary_to_candidate = $12,
        registration_opening_date = $13,
        registration_closing_date = $14,
        no_of_openings = $15,
        education = $17,
        education_qualifications = $18,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $16
      RETURNING *;
    `, [
      jobData.job_title || jobData.title,
      jobData.job_type || jobData.type,
      jobData.job_domain || jobData.domain,
      locationsArray,
      jobData.min_salary,
      jobData.max_salary,
      skillsArray,
      jobData.job_description || jobData.description,
      jobData.mode_of_job || jobData.modeOfJob,
      jobData.min_experience || jobData.minExperience,
      jobData.max_experience || jobData.maxExperience,
      jobData.show_salary_to_candidate,
      jobData.registration_opening_date || jobData.registrationOpeningDate,
      jobData.registration_closing_date || jobData.registrationClosingDate,
      jobData.no_of_openings || jobData.numberOfOpenings,
      id,
      jobData.education || null,
      Array.isArray(jobData.education_qualifications) ? jobData.education_qualifications : (jobData.education ? [jobData.education] : [])
    ]);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    await logAudit(jobData.userId, jobData.userName || 'User', 'JOB_UPDATED', `Updated job: ${jobData.job_title}`, 'job', id, req);

    res.json({
      success: true,
      job: result.rows[0],
      message: 'Job updated successfully'
    });
  } catch (error) {
    console.error('Error updating job:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create job
router.post('/create', async (req, res) => {
  try {
    const jobData = req.body;

    // Check if account is active before allowing job creation
    if (jobData.account_id) {
      const accountCheck = await pool.query(
        "SELECT status FROM accounts WHERE account_id = $1",
        [jobData.account_id]
      );

      if (accountCheck.rows.length === 0) {
        return res.status(404).json({ 
          success: false, 
          error: 'Account not found' 
        });
      }

      if (accountCheck.rows[0].status !== 'Active') {
        return res.status(403).json({ 
          success: false, 
          error: 'Cannot create job for an inactive account. Please contact your administrator.' 
        });
      }
    }

    // Calculate closing date
    const closingDate = new Date();
    closingDate.setDate(closingDate.getDate() + (jobData.job_close_days || 30));

    // Convert arrays to PostgreSQL array format
    const locationsArray = Array.isArray(jobData.locations) ? jobData.locations : [jobData.locations];
    const skillsArray = Array.isArray(jobData.skills) ? jobData.skills : [jobData.skills];

    // Normalize interview_stages to plain string array
    const rawStagesInput = jobData.interview_stages || jobData.hiring_process || [];
    const interviewStagesArray = Array.isArray(rawStagesInput)
      ? rawStagesInput.map(s => (typeof s === 'string' ? s : s.name)).filter(Boolean)
      : [];

    const result = await pool.query(`
      INSERT INTO jobs_enhanced (
        title, company, location, description, requirements,
        salary_range, job_type, experience_level, no_of_openings, status,
        posted_date, created_at, account_id, created_by_user_id,
        job_domain, mode_of_job, min_experience, max_experience,
        min_salary, max_salary, show_salary_to_candidate, skills, locations,
        selected_image, cover_image_id, jd_attachment_name, registration_opening_date, registration_closing_date,
        education, education_qualifications, interview_stages, hiring_process, team_assignments
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', NOW(), NOW(), $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
      RETURNING id;
    `, [
      jobData.job_title ? jobData.job_title.trim() : jobData.job_title,
      'FluidJobs.ai',
      locationsArray.join(', '),
      jobData.job_description,
      skillsArray,
      `${jobData.min_salary} - ${jobData.max_salary}`,
      jobData.job_type,
      `${jobData.min_experience}-${jobData.max_experience} years`,
      jobData.no_of_openings || 1,
      jobData.account_id,
      jobData.created_by_user_id,
      jobData.job_domain,
      jobData.mode_of_job,
      jobData.min_experience,
      jobData.max_experience,
      jobData.min_salary,
      jobData.max_salary,
      jobData.show_salary_to_candidate,
      skillsArray,
      locationsArray,
      jobData.selected_image,
      jobData.cover_image_id || null,
      jobData.jd_attachment_name,
      jobData.registration_opening_date,
      jobData.registration_closing_date,
      jobData.education || null,
      Array.isArray(jobData.education_qualifications) ? jobData.education_qualifications : (jobData.education ? [jobData.education] : []),
      interviewStagesArray,
      JSON.stringify(rawStagesInput),
      jobData.team_assignments ? JSON.stringify(jobData.team_assignments) : '{}'
    ]);

    // Update account last activity
    if (jobData.account_id) {
      await pool.query('UPDATE accounts SET last_activity_at = NOW() WHERE account_id = $1', [jobData.account_id]);
    }

    // Delete draft if exists
    if (jobData.userId) {
      await pool.query('DELETE FROM job_drafts WHERE user_id = $1', [jobData.userId]);
    }

    await logAudit(jobData.created_by_user_id, jobData.userName || 'User', 'JOB_CREATED', `Created job: ${jobData.job_title}`, 'job', result.rows[0].id, req);

    emit('job_created', { accountId: jobData.account_id || null, jobId: result.rows[0].id, title: jobData.job_title });

    res.json({
      success: true,
      jobId: result.rows[0].id,
      message: 'Job created successfully'
    });
  } catch (error) {
    console.error('Error creating job:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


// DELETE /api/jobs-enhanced/:id -- permanently delete a closed job (Admin/SuperAdmin only)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user && req.user.role;

    if (!['Admin', 'SuperAdmin', 'superadmin', 'admin'].includes(userRole)) {
      return res.status(403).json({ success: false, error: 'Only Admin or SuperAdmin can delete job openings.' });
    }

    const jobCheck = await pool.query('SELECT id, status, title FROM jobs_enhanced WHERE id = $1', [id]);
    if (jobCheck.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found.' });
    }
    if ((jobCheck.rows[0].status || '').toLowerCase() !== 'closed') {
      return res.status(400).json({ success: false, error: 'Only closed job openings can be deleted.' });
    }

    await pool.query('DELETE FROM job_applications WHERE job_id = $1', [id]);
    await pool.query('DELETE FROM pipeline_stages WHERE job_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM job_attachments WHERE job_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM saved_jobs WHERE job_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM interviewer_assignments WHERE job_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM job_edit_requests WHERE job_id = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM jobs_enhanced WHERE id = $1', [id]);

    console.log('Job ' + id + ' (' + jobCheck.rows[0].title + ') permanently deleted by ' + req.user.email);
    res.json({ success: true, message: 'Job opening permanently deleted.' });
  } catch (error) {
    console.error('Error deleting job:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;