const express = require('express');
const { isRestricted, restrictedMoveError, RESTRICTED, LIFT_FIRST } = require('../utils/candidateRestriction');
const { isEmail } = require('../utils/isEmail');
const crypto = require('crypto');
const router = express.Router();
const pool = require('../config/database');
const { logAudit } = require('../middleware/auditLogger');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { sendEmail } = require('../utils/emailService');
const { buildCandidateInviteHtml } = require('../utils/emailTemplates');
const { emit } = require('../services/realtimeService');
const { notifyCallingAgent, confirmedFieldChanged, isApproverRole } = require('../utils/callingAgent');

// Send invite to a candidate (portal login link) — auth optional, uses soft token check
router.post('/send-invite', async (req, res) => {
  try {
    // Soft auth: extract user from token if present, but don't block if missing
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    let invitedBy = null;
    let inviterName = 'Fluid.live Team';
    let inviterUserId = null;
    if (token) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        invitedBy = decoded.id;
        inviterUserId = decoded.id || decoded.adminId;
        inviterName = decoded.name || inviterName;
      } catch (e) { /* token invalid — continue without user */ }
    }

    const { candidateId, email, name, jobId } = req.body;
    if (!email || !name) {
      return res.status(400).json({ error: 'Email and name are required' });
    }

    if (await isRestricted(candidateId, email)) {
      return res.status(403).json({ error: `${RESTRICTED} and cannot be invited to a job. ${LIFT_FIRST}` });
    }

    const { buildCandidateJobInviteHtml } = require('../utils/emailTemplates');
    const { sendEmail } = require('../utils/emailService');
    const gmailService = require('../services/gmailService');
    const pool = require('../config/database');

    // Build the job URL — direct link to the public careers job page
    let jobUrl = `${process.env.FRONTEND_URL || 'https://fluidjobs.ai'}/careers`;
    let jobTitle = null;
    let jobLocation = null;

    if (jobId) {
      const jobResult = await pool.query(
        'SELECT id, title, locations FROM jobs_enhanced WHERE id = $1',
        [jobId]
      );
      if (jobResult.rows.length > 0) {
        const job = jobResult.rows[0];
        jobTitle = job.title;
        jobLocation = Array.isArray(job.locations) ? job.locations[0] : job.locations;
        jobUrl = `${process.env.FRONTEND_URL || 'https://fluidjobs.ai'}/careers/job/${jobId}`;
      }
    }

    const subject = jobTitle
      ? `You're invited to apply for ${jobTitle} at Fluid.live`
      : `You're invited to explore opportunities at Fluid.live`;
    const htmlBody = buildCandidateJobInviteHtml({ name, jobTitle, jobUrl, jobLocation, inviterName });

    let emailResult;

    // Try sender's connected Google account first (same as interview/assessment emails)
    if (inviterUserId) {
      emailResult = await gmailService.sendEmail(inviterUserId, { to: email, subject, htmlBody });
      if (emailResult.success) {
        console.log(`✅ Candidate invite sent via Gmail (user ${inviterUserId}) to ${email}`);
      } else {
        console.warn(`⚠️ Gmail send failed for user ${inviterUserId}, falling back to default email service`);
        emailResult = await sendEmail({ to: email, subject, html: htmlBody });
      }
    } else {
      emailResult = await sendEmail({ to: email, subject, html: htmlBody });
    }

    if (!emailResult.success) {
      console.error('Invite email failed:', emailResult.error);
      return res.status(502).json({ error: `The invitation to ${name} was not sent because the email could not be delivered. Check the email settings and try again.` });
    } else {
      console.log(`✅ Candidate invite email sent to ${email}`);
      // Log to email_logs for tracking — store candidate name in template_name field
      try {
        await pool.query(`
          INSERT INTO email_logs (sender_user_id, sender_email, recipient_email, subject, delivery_status, email_type, template_name, sent_at)
          VALUES ($1, $2, $3, $4, 'sent', 'candidate_invite', $5, NOW())
          ON CONFLICT DO NOTHING
        `, [inviterUserId || null, 'noreply@fluidjobs.ai', email, subject, name]);
      } catch (logErr) {
        console.warn('Invite log write failed (non-fatal):', logErr.message);
      }
    }

    res.json({ success: true, message: `Invite sent to ${email}`, emailSent: true });
  } catch (error) {
    console.error('Error sending candidate invite:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/candidates/invite-logs — fetch candidate invite history
router.get('/invite-logs', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });

    const result = await pool.query(`
      SELECT
        el.email_log_id,
        el.recipient_email,
        el.subject,
        el.delivery_status,
        el.sent_at,
        el.sender_email,
        -- Use stored name (template_name) first, then candidates table, then extract from subject
        COALESCE(
          el.template_name,
          c.full_name,
          CASE
            WHEN el.subject LIKE 'You''re invited to apply for%' THEN NULL
            ELSE NULL
          END
        ) AS candidate_name,
        c.candidate_id,
        u.name AS sender_name,
        -- Extract job title from subject
        CASE
          WHEN el.subject LIKE '%invited to apply for%'
            THEN TRIM(SPLIT_PART(SPLIT_PART(el.subject, 'invited to apply for ', 2), ' at Fluid', 1))
          WHEN el.subject LIKE '%invited to explore%'
            THEN 'General Opportunity'
          ELSE NULL
        END AS job_title
      FROM email_logs el
      LEFT JOIN candidates c ON LOWER(c.email) = LOWER(el.recipient_email)
      LEFT JOIN users u ON u.id = el.sender_user_id
      WHERE el.email_type = 'candidate_invite'
      ORDER BY el.sent_at DESC
      LIMIT 200
    `);

    res.json({ success: true, logs: result.rows });
  } catch (error) {
    console.error('Error fetching invite logs:', error);
    res.status(500).json({ error: error.message });
  }
});

// Apply auth to all candidate routes
router.use(authenticateToken);

// Get all candidates
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 10, search = '' } = req.query;
    const offset = (page - 1) * limit;

    let query = `
      SELECT 
        c.candidate_id,
        c.full_name,
        c.phone_number,
        c.email,
        c.gender,
        c.marital_status,
        c.current_company,
        c.notice_period,
        c.current_ctc,
        COALESCE(c.location, c.city) as location,
        c.ip_location,
        c.ip_address,
        c.currently_employed,
        c.previous_company,
        c.expected_ctc,
        c.experience_years,
        c.work_mode,
        c.resume_link,
        c.resume_link as resume_url,
        c.job_profile,
        c.referred_by,
        c.source,
        c.created_at,
        COALESCE((SELECT MAX(ja.resume_score) FROM job_applications ja WHERE ja.candidate_id = c.candidate_id), 0) as resume_score,
        (SELECT ja.applied_at FROM job_applications ja WHERE ja.candidate_id = c.candidate_id ORDER BY ja.applied_at DESC LIMIT 1) as applied_at,
        (SELECT j.title FROM job_applications ja LEFT JOIN jobs_enhanced j ON ja.job_id = j.id WHERE ja.candidate_id = c.candidate_id ORDER BY ja.applied_at DESC LIMIT 1) as job_title,
        (SELECT ja.job_id FROM job_applications ja WHERE ja.candidate_id = c.candidate_id ORDER BY ja.applied_at DESC LIMIT 1) as job_id,
        (SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT('jobId', ja.job_id, 'jobTitle', j.title, 'stage', COALESCE(cps.current_stage, 'Applied')) ORDER BY ja.applied_at DESC), '[]')
         FROM job_applications ja
         LEFT JOIN jobs_enhanced j ON j.id = ja.job_id
         LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = ja.candidate_id
         WHERE ja.candidate_id = c.candidate_id) as applications,
        EXISTS (SELECT 1 FROM candidate_restrictions r WHERE r.candidate_id = c.candidate_id AND r.is_active = true) as is_restricted
      FROM public.candidates c
    `;

    let countQuery = 'SELECT COUNT(*) FROM public.candidates';
    let queryParams = [];
    let countParams = [];

    if (search) {
      query += ` WHERE 
        full_name ILIKE $1 OR 
        email ILIKE $1 OR 
        current_company ILIKE $1 OR 
        city ILIKE $1
      `;
      countQuery += ` WHERE 
        full_name ILIKE $1 OR 
        email ILIKE $1 OR 
        current_company ILIKE $1 OR 
        city ILIKE $1
      `;
      queryParams = [`%${search}%`, limit, offset];
      countParams = [`%${search}%`];
    } else {
      queryParams = [limit, offset];
    }

    query += ` ORDER BY created_at DESC LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;

    const [candidatesResult, countResult] = await Promise.all([
      pool.query(query, queryParams),
      pool.query(countQuery, countParams)
    ]);

    const totalCandidates = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalCandidates / limit);

    res.json({
      status: 'success',
      data: {
        candidates: candidatesResult.rows,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalCandidates,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Error fetching candidates:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch candidates'
    });
  }
});

// Create new candidate
router.post('/', async (req, res) => {
  try {
    const {
      full_name,
      phone_number,
      email,
      gender,
      marital_status,
      current_company,
      notice_period,
      current_ctc,
      location,
      resume_link,
      currently_employed,
      previous_company,
      expected_ctc,
      experience_years
    } = req.body;

    if (!full_name || !email) {
      return res.status(400).json({
        status: 'error',
        message: 'full_name and email are required'
      });
    }
    if (!isEmail(email)) {
      return res.status(400).json({ status: 'error', message: 'Please enter a valid email address.' });
    }

    const checkEmail = await pool.query(
      'SELECT candidate_id FROM public.candidates WHERE email = $1',
      [email]
    );

    if (checkEmail.rows.length > 0) {
      return res.status(409).json({
        status: 'error',
        message: 'Email already exists - duplicate candidate'
      });
    }

    const candidateId = `FLC${Date.now().toString().slice(-8)}`;

    const result = await pool.query(`
      INSERT INTO public.candidates (
        candidate_id, full_name, phone_number, email, gender, marital_status,
        current_company, notice_period, current_ctc, location, resume_link,
        currently_employed, previous_company, expected_ctc, experience_years
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `, [
      candidateId, full_name, phone_number, email, gender, marital_status,
      current_company, notice_period, current_ctc, location, resume_link,
      currently_employed, previous_company, expected_ctc, experience_years
    ]);

    await logAudit(null, 'System', 'CANDIDATE_CREATED', `New candidate: ${full_name} (${email})`, 'candidate', candidateId, req);

    emit('candidate_added', { accountId: null, candidateId, name: full_name });

    res.status(201).json({
      status: 'success',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error creating candidate:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to create candidate'
    });
  }
});

// Get candidate by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT c.*,
        COALESCE(c.resume_link, ja.resume_path) as resume_link,
        COALESCE(c.resume_link, ja.resume_path) as resume_url,
        COALESCE(c.location, c.city) as location,
        COALESCE(ja.resume_score, 0) as resume_score,
        ja.extracted_skills,
        ja.matched_skills,
        ja.missing_skills,
        ja.ai_summary,
        j.title as job_title,
        ja.job_id
       FROM public.candidates c
       LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
       LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
       WHERE c.candidate_id = $1
       ORDER BY ja.resume_score DESC NULLS LAST, ja.applied_at DESC
       LIMIT 1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Candidate not found'
      });
    }

    res.json({
      status: 'success',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error fetching candidate:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch candidate'
    });
  }
});

// Get candidate analytics (scores, skills, mismatches)
router.get('/:id/analytics', async (req, res) => {
  try {
    const { id } = req.params;

    // Get candidate basic info + job application scores
    const candidateResult = await pool.query(
      `SELECT c.candidate_id, c.full_name, c.experience_years,
        COALESCE(ja.resume_score, 0) as resume_score,
        ja.extracted_skills,
        ja.matched_skills,
        ja.missing_skills,
        ja.ai_summary
       FROM public.candidates c
       LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
       WHERE c.candidate_id = $1
       ORDER BY ja.resume_score DESC NULLS LAST
       LIMIT 1`,
      [id]
    );

    if (candidateResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Candidate not found' });
    }

    const candidate = candidateResult.rows[0];
    const overallScore = candidate.resume_score || 0;
    const extractedSkills = Array.isArray(candidate.extracted_skills) ? candidate.extracted_skills : [];
    const matchedSkills = Array.isArray(candidate.matched_skills) ? candidate.matched_skills : [];
    const missingSkills = Array.isArray(candidate.missing_skills) ? candidate.missing_skills : [];

    // Calculate skill-based score (matched / total extracted)
    const skillScore = extractedSkills.length > 0
      ? Math.round((matchedSkills.length / extractedSkills.length) * 100)
      : 0;

    // JD-based score (matched / (matched + missing))
    const totalJdSkills = matchedSkills.length + missingSkills.length;
    const jdScore = totalJdSkills > 0
      ? Math.round((matchedSkills.length / totalJdSkills) * 100)
      : 0;

    // Build skill categories for radar chart
    const skillCategories = {};
    const categoryMap = {
      'Frontend': ['react', 'angular', 'vue', 'html', 'css', 'javascript', 'typescript', 'next.js', 'tailwind', 'sass', 'redux', 'webpack'],
      'Backend': ['node', 'express', 'python', 'java', 'spring', 'django', 'flask', 'ruby', 'rails', 'php', 'laravel', 'go', 'rust', '.net', 'c#'],
      'Database': ['sql', 'postgresql', 'mysql', 'mongodb', 'redis', 'dynamodb', 'firebase', 'elasticsearch', 'cassandra'],
      'DevOps': ['docker', 'kubernetes', 'aws', 'azure', 'gcp', 'ci/cd', 'jenkins', 'terraform', 'ansible', 'linux', 'nginx'],
      'Data Science': ['machine learning', 'deep learning', 'tensorflow', 'pytorch', 'pandas', 'numpy', 'data analysis', 'nlp', 'ai'],
      'Soft Skills': ['communication', 'leadership', 'teamwork', 'problem solving', 'agile', 'scrum', 'project management']
    };

    for (const [category, keywords] of Object.entries(categoryMap)) {
      const matched = matchedSkills.filter(s => keywords.some(k => s.toLowerCase().includes(k)));
      const total = extractedSkills.filter(s => keywords.some(k => s.toLowerCase().includes(k)));
      if (total.length > 0) {
        skillCategories[category] = Math.round((matched.length / total.length) * 100);
      }
    }

    // If no categories matched, create generic ones from available skills
    if (Object.keys(skillCategories).length === 0 && extractedSkills.length > 0) {
      const chunkSize = Math.ceil(extractedSkills.length / 4);
      const chunks = [];
      for (let i = 0; i < extractedSkills.length; i += chunkSize) {
        chunks.push(extractedSkills.slice(i, i + chunkSize));
      }
      const labels = ['Technical', 'Tools', 'Domain', 'Other'];
      chunks.forEach((chunk, idx) => {
        const matchCount = chunk.filter(s => matchedSkills.includes(s)).length;
        skillCategories[labels[idx] || `Skills ${idx + 1}`] = chunk.length > 0 ? Math.round((matchCount / chunk.length) * 100) : 0;
      });
    }

    // Potential mismatches analysis
    const mismatches = [];

    // Experience check
    const expYears = parseFloat(candidate.experience_years) || 0;
    if (expYears < 1) {
      mismatches.push({ label: 'Experience', detail: 'Less than 1 year of experience detected.' });
    } else if (expYears > 15) {
      mismatches.push({ label: 'Experience', detail: `${expYears} years of experience — may be overqualified for mid-level roles.` });
    }

    // Missing skills
    if (missingSkills.length > 0) {
      mismatches.push({
        label: 'Missing Skills',
        detail: `Key requirements not found: ${missingSkills.slice(0, 5).join(', ')}${missingSkills.length > 5 ? ` (+${missingSkills.length - 5} more)` : ''}`
      });
    }

    // Low score warning
    if (overallScore > 0 && overallScore < 40) {
      mismatches.push({ label: 'Low Match Score', detail: `Overall score is ${overallScore}/100 — weak alignment with job requirements.` });
    }

    // No mismatches found
    if (mismatches.length === 0) {
      mismatches.push({ label: 'No Issues', detail: 'No significant mismatches detected based on available data.' });
    }

    res.json({
      success: true,
      analytics: {
        overallScore,
        skillScore,
        jdScore,
        extractedSkills,
        matchedSkills,
        missingSkills,
        skillCategories,
        mismatches,
        summary: candidate.ai_summary || null
      }
    });

  } catch (error) {
    console.error('Error fetching candidate analytics:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch analytics' });
  }
});

// Whitelist of fields to track in edit history (field -> human label)
const TRACKED_FIELDS = {
  full_name:        'Full Name',
  email:            'Email',
  phone_number:     'Phone Number',
  location:         'Current City',
  current_company:  'Current Company',
  current_ctc:      'Current CTC',
  expected_ctc:     'Expected CTC',
  experience_years: 'Experience (Years)',
  notice_period:    'Notice Period',
  job_title:        'Current Role',
  previous_company: 'Previous Company',
  gender:           'Gender',
  marital_status:   'Marital Status',
};

// GET /api/candidates/:id/edit-history
router.get('/:id/edit-history', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT id, candidate_id, job_id, field_name, field_label,
              old_value, new_value, edited_by, edited_by_role, edited_at
       FROM candidate_edit_history
       WHERE candidate_id = $1
       ORDER BY edited_at DESC`,
      [id]
    );
    res.json({ success: true, history: result.rows });
  } catch (error) {
    console.error('Error fetching edit history:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update candidate by ID
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    // Check if candidate exists — fetch current values for diff
    const checkCandidate = await pool.query(
      'SELECT * FROM public.candidates WHERE candidate_id = $1',
      [id]
    );

    if (checkCandidate.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Candidate not found'
      });
    }

    const oldRow = checkCandidate.rows[0];

    // Only a changed email is checked, so older profiles can still be saved
    if (data.email && data.email !== oldRow.email && !isEmail(data.email)) {
      return res.status(400).json({ status: 'error', message: 'Please enter a valid email address.' });
    }

    // Map frontend fields (camelCase) to DB columns (snake_case)
    // Also handle nested objects like ctc
    const dbFields = {
      full_name: data.name || data.full_name,
      phone_number: data.phone || data.phone_number,
      email: data.email,
      gender: data.gender,
      marital_status: data.maritalStatus || data.marital_status,
      current_company: data.currentCompany || data.current_company,
      notice_period: data.noticePeriod || data.notice_period,
      location: data.location,
      city: data.location, // keep city in sync with location
      resume_link: data.resumeUrl || data.resume_link,
      currently_employed: data.currentlyEmployed || data.currently_employed,
      previous_company: data.lastWorkingDay || data.previous_company, // Mapping lastWorkingDay to previous_company
      experience_years: [data.experience, data.experienceYears, data.experience_years].map(parseFloat).find(Number.isFinite), // 0 is a real answer
      job_title: data.jobTitle || data.job_title,
      last_working_day: data.lastWorkingDay || data.last_working_day, // saving to specific col as well if needed
      mode_of_job: data.modeOfJob || data.mode_of_job,
      joining_date: data.joiningDate || data.joining_date,
      updated_at: new Date()
    };

    // Handle CTC
    if (data.ctc) {
      dbFields.current_ctc = data.ctc.current;
      dbFields.expected_ctc = data.ctc.expected;
      dbFields.current_salary = data.ctc.current ? data.ctc.current.toString() : null; // Legacy/String col support
      dbFields.expected_salary = data.ctc.expected ? data.ctc.expected.toString() : null;
    } else {
      if (data.current_ctc) dbFields.current_ctc = data.current_ctc;
      if (data.expected_ctc) dbFields.expected_ctc = data.expected_ctc;
    }

    // Construct dynamic UPDATE query
    const keys = Object.keys(dbFields).filter(k => dbFields[k] !== undefined);
    const values = keys.map(k => dbFields[k]);

    if (keys.length === 0) {
      return res.status(400).json({ status: 'error', message: 'No fields to update' });
    }

    const setClause = keys.map((key, index) => `${key} = $${index + 2}`).join(', ');
    const query = `UPDATE public.candidates SET ${setClause} WHERE candidate_id = $1 RETURNING *`;

    const result = await pool.query(query, [id, ...values]);

    // Write edit history for tracked fields that actually changed
    try {
      const editorId   = String(req.user?.id || req.user?.adminId || data.updatedBy || '');
      const editorName = req.user?.name || req.user?.email || data.updatedByName || 'System';
      const editorRole = req.user?.role || '';
      const jobId      = data.jobId ? parseInt(data.jobId) : null;

      const historyInserts = [];
      for (const [col, label] of Object.entries(TRACKED_FIELDS)) {
        if (dbFields[col] === undefined) continue;
        const oldVal = oldRow[col] !== null && oldRow[col] !== undefined ? String(oldRow[col]) : null;
        const newVal = dbFields[col] !== null && dbFields[col] !== undefined ? String(dbFields[col]) : null;
        if (oldVal !== newVal) {
          historyInserts.push(
            pool.query(
              `INSERT INTO candidate_edit_history
                 (candidate_id, job_id, field_name, field_label, old_value, new_value, edited_by_id, edited_by, edited_by_role)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
              [id, jobId, col, label, oldVal, newVal, editorId, editorName, editorRole]
            )
          );
        }
      }
      if (historyInserts.length > 0) await Promise.all(historyInserts);
    } catch (histErr) {
      console.warn('Edit history write failed (non-fatal):', histErr.message);
    }

    await logAudit(null, 'System', 'CANDIDATE_UPDATED', `Candidate updated: ${dbFields.full_name || id}`, 'candidate', id, req);

    // An Admin/SuperAdmin change to a confirmed field triggers a fresh verification call.
    if (isApproverRole(req.user?.role) && confirmedFieldChanged(oldRow, dbFields)) {
      notifyCallingAgent(id, data.jobId, 'data_changed');
    }

    emit('candidate_updated', { accountId: null, candidateId: id });

    res.json({
      status: 'success',
      data: result.rows[0]
    });

  } catch (error) {
    console.error('Error updating candidate:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to update candidate',
      error: error.message
    });
  }
});


// Update candidate pipeline stage (with chronological history stacking)
// Sales can only view candidates
router.put('/:id/stage', requireRole('admin', 'superadmin', 'hr', 'recruiter', 'interviewer'), async (req, res) => {
  try {
    const { id } = req.params;
    const { currentStage, status, reason, feedback, jobId } = req.body;

    const newStage = currentStage || status;
    if (!newStage) {
      return res.status(400).json({ status: 'error', message: 'currentStage or status is required' });
    }

    const restricted = await restrictedMoveError(id, newStage);
    if (restricted) return res.status(403).json({ status: 'error', message: restricted });

    const feedbackText = feedback || reason || null;
    const jobIdVal = jobId ? parseInt(jobId) : 0;
    const { id: userId, name: userName, role: userRole } = req.user; // from the login, never from the request

    // 1. Update current_stage on the candidates table
    const updateResult = await pool.query(
      `UPDATE candidates
       SET current_stage = $1,
           current_stage_since = NOW(),
           last_stage_change_at = NOW(),
           last_stage_change_by = $3,
           updated_at = NOW()
       WHERE candidate_id = $2
       RETURNING *`,
      [newStage, id, userName]
    );

    if (updateResult.rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Candidate not found' });
    }

    // 2. Map frontend stage names to DB status values for job_applications
    const stageMap = {
      'Applied': 'submitted',
      'Screening': 'screening',
      'CV Shortlist': 'cv_shortlisted',
      'CV Shortlisted': 'cv_shortlisted',
      'HM Review': 'hm_review',
      'Assignment': 'assignment',
      'L1 Technical': 'l1_technical',
      'L2 Technical': 'l2_technical',
      'HR Round': 'hr_round',
      'Selected': 'selected',
      'Rejected': 'rejected',
      'Dropped': 'dropped',
      'No Show': 'no_show',
      'On Hold': 'on_hold',
    };
    const dbStatus = stageMap[newStage] || newStage.toLowerCase().replace(/\s+/g, '_');

    // 3. Update the most recent job_application for this candidate
    await pool.query(
      `UPDATE job_applications 
       SET status = $1
       WHERE candidate_id = $2 
       AND application_id = (
         SELECT application_id FROM job_applications 
         WHERE candidate_id = $2 
         ORDER BY applied_at DESC 
         LIMIT 1
       )`,
      [dbStatus, id]
    );

    // 3b. Also update candidate_pipeline_stages (what the pipeline board reads on load)
    try {
      await pool.query(
        `UPDATE candidate_pipeline_stages
         SET current_stage = $1,
             updated_at    = NOW(),
             updated_by    = $2
         WHERE candidate_id = $3`,
        [newStage, userName, id]
      );
    } catch (psErr) {
      // Non-fatal – table may not exist in all envs
      console.warn('Could not update candidate_pipeline_stages (non-fatal):', psErr.message);
    }

    // 4. Log the chronological stage history (Stacked Feedback)
    try {
      await pool.query(
        `INSERT INTO candidate_stage_history 
         (candidate_id, job_id, from_stage, to_stage, stage_index, moved_by_user_id, moved_by_name, moved_by_role, moved_at, feedback, reason)
         VALUES ($1, $2, NULL, $3, 0, $4, $5, $6, NOW(), $7, $8)`,
        [id, jobIdVal, newStage, userId, userName, userRole, feedbackText, feedbackText]
      );
    } catch (historyErr) {
      console.warn('Could not log stage history (non-fatal):', historyErr.message);
    }

    try {
      await logAudit(null, userName, 'STAGE_UPDATED',
        `Candidate ${id} moved to stage: ${newStage}${feedbackText ? ` | Feedback: ${feedbackText}` : ''}`,
        'candidate', id, req);
    } catch (auditErr) { }

    // Emit real-time event
    try {
      const jobRow = jobIdVal ? await pool.query('SELECT account_id FROM jobs_enhanced WHERE id = $1', [jobIdVal]) : { rows: [] };
      const accountId = jobRow.rows[0]?.account_id || null;
      emit('candidate_stage_moved', { accountId, jobId: jobIdVal, candidateId: id, newStage });
    } catch (_) {}

    res.json({
      success: true,
      data: updateResult.rows[0],
      candidateId: id,
      stage: newStage,
      message: `Stage updated to ${newStage}`
    });

  } catch (error) {
    console.error('Error updating candidate stage:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to update candidate stage',
      error: error.message
    });
  }
});


// Send job notification to existing candidate
router.post('/send-job-notification', async (req, res) => {
  try {
    const { candidateId, email, name, jobId } = req.body;

    if (!email || !name || !jobId) {
      return res.status(400).json({ error: 'Email, name, and jobId are required' });
    }

    if (await isRestricted(candidateId, email)) {
      return res.status(403).json({ error: `${RESTRICTED} and cannot be invited to a job. ${LIFT_FIRST}` });
    }

    const nodemailer = require('nodemailer');

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return res.status(500).json({ error: 'Email service not configured' });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });

    // Fetch job details
    const jobResult = await pool.query(
      'SELECT job_title, job_type, locations, min_salary, max_salary, job_description FROM public.jobs_enhanced WHERE job_id = $1',
      [jobId]
    );

    if (jobResult.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const job = jobResult.rows[0];

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: `New Job Opportunity: ${job.job_title}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <p style="font-size: 16px; color: #333; line-height: 1.6;">Hello ${name},</p>
          
          <p style="font-size: 16px; color: #333; line-height: 1.6;">
            We have an exciting new job opportunity that matches your profile!
          </p>
          
          <div style="background-color: #f8f9fa; border-left: 4px solid #4285F4; padding: 20px; margin: 20px 0; border-radius: 5px;">
            <h3 style="margin: 0 0 15px 0; color: #4285F4; font-size: 20px;">${job.job_title}</h3>
            <p style="margin: 8px 0; color: #555; font-size: 14px;"><strong>Type:</strong> ${job.job_type}</p>
            <p style="margin: 8px 0; color: #555; font-size: 14px;"><strong>Location:</strong> ${Array.isArray(job.locations) ? job.locations.join(', ') : job.locations}</p>
            ${job.min_salary && job.max_salary ? `<p style="margin: 8px 0; color: #555; font-size: 14px;"><strong>Salary:</strong> ₹${(job.min_salary / 100000).toFixed(1)} - ₹${(job.max_salary / 100000).toFixed(1)} LPA</p>` : ''}
          </div>
          
          <p style="font-size: 16px; color: #333; line-height: 1.6; margin-top: 20px;">
            Login to your FluidJobs.ai account to view full details and apply:
          </p>
          
          <div style="margin: 30px 0; text-align: center;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/login" 
               style="background-color: #4285F4; color: white; padding: 14px 40px; text-decoration: none; border-radius: 5px; display: inline-block; font-size: 16px; font-weight: bold;">
              View Job Details
            </a>
          </div>
          
          <p style="font-size: 16px; color: #333; line-height: 1.6; margin-top: 30px;">
            Best regards,<br>
            <strong>Team FluidJobs.ai</strong>
          </p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);

    res.json({ message: 'Job notification sent successfully' });
  } catch (error) {
    console.error('Error sending job notification:', error.message);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Failed to send job notification', details: error.message });
  }
});

// Get candidate statistics
router.get('/stats/overview', async (req, res) => {
  try {
    const stats = await Promise.all([
      pool.query('SELECT COUNT(*) as total FROM public.candidates'),
      pool.query('SELECT COUNT(*) as employed FROM public.candidates WHERE currently_employed = \'Yes\''),
      pool.query('SELECT COUNT(*) as fresher FROM public.candidates WHERE currently_employed = \'Fresher\''),
      pool.query('SELECT AVG(experience_years) as avg_experience FROM public.candidates WHERE experience_years > 0'),
      pool.query(`
        SELECT location, COUNT(*) as count 
        FROM public.candidates 
        WHERE location IS NOT NULL 
        GROUP BY location 
        ORDER BY count DESC 
        LIMIT 5
      `)
    ]);

    res.json({
      status: 'success',
      data: {
        totalCandidates: parseInt(stats[0].rows[0].total),
        employedCandidates: parseInt(stats[1].rows[0].employed),
        fresherCandidates: parseInt(stats[2].rows[0].fresher),
        averageExperience: parseFloat(stats[3].rows[0].avg_experience || 0).toFixed(1),
        topLocations: stats[4].rows
      }
    });

  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch statistics'
    });
  }
});

// Get candidate stage history
router.get('/:id/history', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT 
        history_id as id,
        candidate_id,
        job_id,
        from_stage,
        to_stage,
        stage_index,
        moved_by_name,
        moved_at,
        feedback,
        reason
       FROM candidate_stage_history 
       WHERE candidate_id = $1 
       ORDER BY moved_at DESC`,
      [id]
    );

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching candidate history:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch candidate history',
      error: error.message
    });
  }
});

// ── CANDIDATE COMMENTS ────────────────────────────────────────────────────────

// GET /api/candidates/:id/comments?jobId=
router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { jobId } = req.query;

    const params = [id];
    let jobFilter = '';
    if (jobId) {
      jobFilter = ' AND (job_id = $2 OR job_id IS NULL)';
      params.push(parseInt(jobId));
    }

    const result = await pool.query(
      `SELECT id, candidate_id, job_id, comment_text, author_id, author_name, author_role, created_at
       FROM candidate_comments
       WHERE candidate_id = $1${jobFilter}
       ORDER BY created_at ASC`,
      params
    );

    res.json({ success: true, comments: result.rows });
  } catch (error) {
    console.error('Error fetching candidate comments:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/candidates/:id/comments
router.post('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { comment_text, job_id } = req.body;

    if (!comment_text || !comment_text.trim()) {
      return res.status(400).json({ success: false, error: 'comment_text is required' });
    }

    // Resolve author from JWT
    const author_id = String(req.user.id || req.user.adminId || '');
    const author_name = req.user.name || req.user.email || 'Unknown';
    const author_role = req.user.role || 'User';

    const result = await pool.query(
      `INSERT INTO candidate_comments (candidate_id, job_id, comment_text, author_id, author_name, author_role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [id, job_id ? parseInt(job_id) : null, comment_text.trim(), author_id, author_name, author_role]
    );

    res.status(201).json({ success: true, comment: result.rows[0] });
  } catch (error) {
    console.error('Error posting candidate comment:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
