const express = require('express');
const multer = require('multer');
const path = require('path');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const axios = require('axios');
const pdfParse = require('pdf-parse');
const router = express.Router();
const { sendApplicationConfirmation, sendStageUpdate } = require('../utils/emailTemplates');

const SARVAM_API_KEY = process.env.SARVAM_API_KEY;
const SARVAM_API_URL = 'https://api.sarvam.ai/v1/chat/completions';

async function analyzeResumeInBackground(applicationId, fileBuffer, jobId) {
  try {
    if (!SARVAM_API_KEY) {
      console.warn(`⚠️ SARVAM_API_KEY not set — skipping resume analysis for application #${applicationId}`);
      return;
    }

    // Extract text from PDF
    let resumeText = '';
    try {
      const pdfData = await pdfParse(fileBuffer);
      resumeText = pdfData.text || '';
    } catch (pdfErr) {
      console.warn(`⚠️ PDF parse failed for application #${applicationId}:`, pdfErr.message);
      return;
    }

    if (!resumeText.trim()) {
      console.warn(`⚠️ No text extracted from resume for application #${applicationId}`);
      return;
    }

    // Fetch JD
    const jobResult = await pool.query(
      `SELECT title, description, skills FROM jobs_enhanced WHERE id = $1`,
      [jobId]
    );
    const job = jobResult.rows[0] || {};
    const jobDescription = job.description || '';
    const jobTitle = job.title || '';

    const prompt = `You are an expert technical recruiter. Analyze the following resume and job description.

RESUME:
${resumeText.slice(0, 4000)}

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jobDescription.slice(0, 2000)}

Return ONLY a valid JSON object (no markdown, no explanation) in this exact format:
{"skills":["skill1","skill2"],"score":75,"matched_skills":["skill1"],"missing_skills":["skill2"],"summary":"One sentence summary"}

Rules:
- "skills": up to 15 key technical and professional skills extracted from the resume
- "score": 0-100 match score of resume vs job description
- "matched_skills": skills from resume that match the JD requirements
- "missing_skills": key JD requirements not found in resume
- "summary": brief one-sentence assessment`;

    console.log(`🔍 Analyzing resume for application #${applicationId} (job: ${jobTitle})`);

    const response = await axios.post(
      SARVAM_API_URL,
      { model: 'sarvam-30b', messages: [{ role: 'user', content: prompt }], temperature: 0.1, max_tokens: 1000 },
      { headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SARVAM_API_KEY}` }, timeout: 30000 }
    );

    let raw = response.data?.choices?.[0]?.message?.content || '';
    raw = raw.replace(/```json/g, '').replace(/```/g, '').trim();

    let result;
    try { result = JSON.parse(raw); } catch {
      const scoreMatch = raw.match(/"score"\s*:\s*(\d+)/);
      result = { skills: [], score: scoreMatch ? parseInt(scoreMatch[1]) : 0 };
    }

    await pool.query(
      `UPDATE job_applications SET resume_score = $1, extracted_skills = $2 WHERE application_id = $3`,
      [result.score || 0, JSON.stringify(result.skills || []), applicationId]
    );
    console.log(`✅ Resume analyzed for application #${applicationId}: score=${result.score}, skills=${(result.skills || []).length}`);
  } catch (err) {
    console.warn(`⚠️ Resume analysis failed for application #${applicationId}:`, err.message);
  }
}

// ── Multer setup for public CV uploads — memory storage → MinIO ───────────────
const { minioClient, MINIO_BUCKET } = require('../config/storage');

const cvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf|doc|docx/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF, DOC, DOCX files allowed'));
  }
});

async function uploadCvToMinio(file) {
  const safe = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const objectName = `applications/${Date.now()}-${safe}`;
  // Add 10s timeout to prevent hanging
  await Promise.race([
    minioClient.putObject(MINIO_BUCKET, objectName, file.buffer, file.buffer.length, { 'Content-Type': file.mimetype }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('MinIO upload timeout')), 10000))
  ]);
  return `https://s3.fluidjobs.ai:9002/${MINIO_BUCKET}/${objectName}`;
}

// Local filesystem fallback when MinIO is unavailable
async function uploadCvToLocal(file) {
  const fs = require('fs');
  const uploadDir = path.join(__dirname, '../uploads/applications');
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
  const safe = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filename = `${Date.now()}-${safe}`;
  const filepath = path.join(uploadDir, filename);
  fs.writeFileSync(filepath, file.buffer);
  // Return a relative path that the backend can serve
  return `/uploads/applications/${filename}`;
}

// Safe wrapper — tries MinIO first, falls back to local storage
async function safeUploadCvToMinio(file) {
  try {
    return await uploadCvToMinio(file);
  } catch (err) {
    console.warn('[public-apply] MinIO upload failed, using local storage:', err.message);
    try {
      return await uploadCvToLocal(file);
    } catch (localErr) {
      console.warn('[public-apply] Local storage also failed:', localErr.message);
      return null;
    }
  }
}

// ── CHECK REJECTED CANDIDATE (public, no auth) ────────────────────────────────
// Called from careers page before form submission to warn about rejection cooldown
router.post('/check-rejected', async (req, res) => {
  try {
    const { jobId, email, phone, fullName } = req.body;
    if (!jobId || (!email && !phone)) {
      return res.json({ success: true, isRejected: false });
    }

    // Find candidate by email or phone
    const candidateResult = await pool.query(
      `SELECT candidate_id, full_name, email, phone_number
       FROM candidates
       WHERE LOWER(email) = LOWER($1) OR phone_number = $2
       LIMIT 1`,
      [email || '', phone || '']
    );

    if (candidateResult.rows.length === 0) {
      return res.json({ success: true, isRejected: false });
    }

    const candidate = candidateResult.rows[0];

    // Check if this candidate is in Rejected stage for this specific job
    const pipelineResult = await pool.query(
      `SELECT current_stage, stage_history, updated_at
       FROM candidate_pipeline_stages
       WHERE job_id = $1 AND candidate_id = $2`,
      [parseInt(jobId), candidate.candidate_id]
    );

    if (pipelineResult.rows.length === 0) {
      return res.json({ success: true, isRejected: false });
    }

    const { current_stage, stage_history, updated_at } = pipelineResult.rows[0];

    if (current_stage !== 'Rejected') {
      return res.json({ success: true, isRejected: false });
    }

    // Find the rejection timestamp from stage_history
    const history = Array.isArray(stage_history) ? stage_history : [];
    const rejectionEntry = [...history].reverse().find((e) => e.toStage === 'Rejected');
    const rejectedAt = rejectionEntry?.timestamp || updated_at;
    const rejectedDate = new Date(rejectedAt);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - rejectedDate.getTime()) / (1000 * 60 * 60 * 24));
    const cooldownDays = 180;
    const remainingDays = cooldownDays - diffDays;

    if (remainingDays <= 0) {
      // Cooldown expired — allow re-application
      return res.json({ success: true, isRejected: false });
    }

    return res.json({
      success: true,
      isRejected: true,
      candidateName: candidate.full_name,
      email: candidate.email,
      phone: candidate.phone_number,
      rejectedAt: rejectedDate.toISOString(),
      remainingDays,
      message: `This candidate (${candidate.full_name}) was previously rejected for this job and is in a ${cooldownDays}-day cooldown period. ${remainingDays} day(s) remaining.`
    });

  } catch (error) {
    console.error('[check-rejected] Error:', error.message);
    return res.json({ success: true, isRejected: false }); // Fail open — don't block application
  }
});

// ── PUBLIC APPLY (no auth) ─────────────────────────────────────────────────────
// Called from the careers page application form
router.post('/public-apply', cvUpload.single('cv'), async (req, res) => {
  try {
    const {
      jobId, fullName, email, phone,
      gender, maritalStatus,
      experience, currentlyWorking,
      currentCompany, noticePeriod, currentCTC,
      lastCompany, joiningDate, lastCTC,
      expectedCTC, currentCity, workMode, jobProfile
    } = req.body;

    if (!fullName || !email || !phone) {
      return res.status(400).json({ success: false, message: 'Name, email and phone are required.' });
    }

    // General application (no specific job) — store candidate only, no job_applications record
    if (!jobId) {
      let candidateId;
      const existing = await pool.query(
        `SELECT candidate_id FROM candidates WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      if (existing.rows.length > 0) {
        candidateId = existing.rows[0].candidate_id;
        // Update with latest info
        await pool.query(
          `UPDATE candidates SET full_name=$1, phone_number=$2, updated_at=CURRENT_TIMESTAMP WHERE candidate_id=$3`,
          [fullName, phone, candidateId]
        );
      } else {
        const { generateCandidateId } = require('../utils/candidateIdGenerator');
        const newId = await generateCandidateId('General Application');
        const expectedCTCNum = expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null;
        await pool.query(
          `INSERT INTO candidates (candidate_id, full_name, email, phone_number, gender, marital_status,
            city, work_mode, work_status, experience_years, expected_ctc, joining_date, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Active',$9,$10,$11,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
          [newId, fullName, email.toLowerCase(), phone, gender||null, maritalStatus||null,
           currentCity||null, workMode||null, experience ? parseFloat(experience) : null,
           expectedCTCNum, joiningDate||null]
        );
        candidateId = newId;
      }
      const resumePath = req.file ? await safeUploadCvToMinio(req.file) : null;
      console.log(`✅ General application: ${fullName} (${email}) → candidate ${candidateId}`);
      return res.json({ success: true, message: 'Application submitted successfully! We will review your profile and get in touch.', candidateId });
    }

    // 1. Verify the job exists and is published
    const jobCheck = await pool.query(
      `SELECT id, title, status FROM jobs_enhanced WHERE id = $1`,
      [parseInt(jobId)]
    );
    if (jobCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }
    const job = jobCheck.rows[0];
    const jobStatus = (job.status || '').toLowerCase();
    if (!['published', 'active'].includes(jobStatus)) {
      return res.status(400).json({ success: false, message: 'This job is no longer accepting applications.' });
    }

    // 2. Find or create candidate by email
    let candidateId;
    const existing = await pool.query(
      `SELECT candidate_id FROM candidates WHERE LOWER(email) = LOWER($1)`,
      [email]
    );

    if (existing.rows.length > 0) {
      candidateId = existing.rows[0].candidate_id;
      // Update existing candidate with latest info
      await pool.query(
        `UPDATE candidates SET
          full_name = COALESCE($1, full_name),
          phone_number = COALESCE($2, phone_number),
          updated_at = CURRENT_TIMESTAMP
         WHERE candidate_id = $3`,
        [fullName, phone, candidateId]
      );
    } else {
      // Create new candidate record from form data
      const { generateCandidateId } = require('../utils/candidateIdGenerator');
      const newId = await generateCandidateId(job.title);
      const currentCTCNum = currentCTC ? parseFloat(String(currentCTC).replace(/[^0-9.]/g, '')) : null;
      const expectedCTCNum = expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null;

      // Build INSERT dynamically using only columns that exist
      await pool.query(
        `INSERT INTO candidates (
          candidate_id, full_name, email, phone_number,
          gender, marital_status, current_company, notice_period,
          current_ctc, city, work_mode, work_status,
          experience_years, expected_ctc, joining_date,
          source, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7, $8,
          $9, $10, $11, 'Active',
          $12, $13, $14,
          'Applied', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )`,
        [
          newId,
          fullName,
          email.toLowerCase(),
          phone,
          gender || null,
          maritalStatus || null,
          currentCompany || lastCompany || null,
          noticePeriod || null,
          currentCTCNum,
          currentCity || null,
          workMode || null,
          experience ? parseFloat(experience) : null,
          expectedCTCNum,
          joiningDate || null
        ]
      );
      candidateId = newId;
    }

    // 3. Check for duplicate application
    const dupCheck = await pool.query(
      `SELECT application_id FROM job_applications WHERE job_id = $1 AND candidate_id = $2`,
      [parseInt(jobId), candidateId]
    );
    if (dupCheck.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'You have already applied for this job.' });
    }

    // 4. Store CV path if uploaded
    const resumePath = req.file ? await safeUploadCvToMinio(req.file) : null;

    // Also update the candidate's resume_link so View Resume works everywhere
    if (resumePath) {
      await pool.query(
        'UPDATE candidates SET resume_link = $1 WHERE candidate_id = $2',
        [resumePath, candidateId]
      ).catch(e => console.warn('[public-apply] Could not update resume_link:', e.message));
    }

    // 5. Create the job application record
    // user_id is nullable for public applicants — pass NULL (requires user_id to be nullable)
    // If the column still has NOT NULL, we pass empty string as fallback
    let appResult;
    try {
      appResult = await pool.query(
        `INSERT INTO job_applications (job_id, candidate_id, user_id, status, resume_path, applied_at)
         VALUES ($1, $2, NULL, 'submitted', $3, CURRENT_TIMESTAMP)
         RETURNING application_id`,
        [parseInt(jobId), candidateId, resumePath]
      );
    } catch (insertErr) {
      // Fallback: user_id column may still have NOT NULL — use empty string
      if (insertErr.message && insertErr.message.includes('user_id')) {
        appResult = await pool.query(
          `INSERT INTO job_applications (job_id, candidate_id, user_id, status, resume_path, applied_at)
           VALUES ($1, $2, '', 'submitted', $3, CURRENT_TIMESTAMP)
           RETURNING application_id`,
          [parseInt(jobId), candidateId, resumePath]
        );
      } else {
        throw insertErr;
      }
    }

    const newApplicationId = appResult.rows[0].application_id;
    console.log(`✅ Public application: ${fullName} (${email}) applied to job ${jobId} [${job.title}] → app#${newApplicationId}`);

    // 6. Create the initial pipeline stage entry so the candidate appears in 'Applied' column
    const initHistory = JSON.stringify([{
      fromStage: 'Applied',
      toStage: 'Applied',
      timestamp: new Date().toISOString(),
      changedBy: 'Applicant',
      reason: 'Application submitted via careers page'
    }]);
    await pool.query(
      `INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at)
       VALUES ($1, $2, 'Applied', $3::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (job_id, candidate_id) DO NOTHING`,
      [parseInt(jobId), candidateId, initHistory]
    ).catch(err => console.warn('[public-apply] Pipeline stage insert skipped:', err.message));

    // Background: analyze resume and score it against the JD (non-blocking)
    if (req.file && req.file.buffer) {
      setImmediate(() => analyzeResumeInBackground(newApplicationId, req.file.buffer, parseInt(jobId)));
    }

    // ── Email automation (non-blocking) ──────────────────────────────────────
    setImmediate(async () => {
      try {
        // 1. Confirmation email to candidate
        await sendApplicationConfirmation(email, fullName, job.title, 'Fluid.live');
        console.log(`✅ Application confirmation sent to ${email}`);
      } catch (e) {
        console.warn('⚠️ Confirmation email failed:', e.message);
      }

      try {
        // 2. Internal notification to all SuperAdmin / Admin / Recruiter / HR users
        const notifyResult = await pool.query(`
          SELECT DISTINCT u.email, u.name, u.role
          FROM users u
          WHERE u.role IN ('SuperAdmin', 'Admin', 'Recruiter', 'HR')
            AND u.email IS NOT NULL
            AND u.email != ''
          LIMIT 50
        `);

        const summary = [
          experience ? `${experience} yrs experience` : null,
          currentCompany || lastCompany ? `at ${currentCompany || lastCompany}` : null,
          currentCity ? `based in ${currentCity}` : null,
          noticePeriod ? `notice: ${noticePeriod}` : null,
        ].filter(Boolean).join(' · ');

        const { sendEmail } = require('../utils/emailService');
        for (const staff of notifyResult.rows) {
          await sendEmail({
            to: staff.email,
            subject: `New Application: ${fullName} → ${job.title}`,
            html: `<!DOCTYPE html><html><body style="margin:0;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f9fafb;">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
  <div style="background:linear-gradient(135deg,#1e40af,#3b82f6);padding:24px 32px;">
    <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#bfdbfe;text-transform:uppercase;letter-spacing:0.08em;">New Application</p>
    <h2 style="margin:0;color:#fff;font-size:20px;font-weight:700;">${job.title}</h2>
  </div>
  <div style="padding:28px 32px;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;width:40%;">
          <span style="font-size:12px;color:#9ca3af;font-weight:500;">Name</span>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:14px;color:#111827;font-weight:600;">${fullName}</span>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:12px;color:#9ca3af;font-weight:500;">Email</span>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <a href="mailto:${email}" style="font-size:14px;color:#2563eb;">${email}</a>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:12px;color:#9ca3af;font-weight:500;">Phone</span>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:14px;color:#111827;">${phone}</span>
        </td>
      </tr>
      ${summary ? `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:12px;color:#9ca3af;font-weight:500;">Summary</span>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #f3f4f6;">
          <span style="font-size:13px;color:#374151;">${summary}</span>
        </td>
      </tr>` : ''}
      <tr>
        <td style="padding:8px 0;">
          <span style="font-size:12px;color:#9ca3af;font-weight:500;">Applied</span>
        </td>
        <td style="padding:8px 0;">
          <span style="font-size:13px;color:#374151;">${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} IST</span>
        </td>
      </tr>
    </table>
  </div>
  <div style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#9ca3af;">
    Fluid.live Hiring Platform · noreply@fluidjobs.ai
  </div>
</div>
</body></html>`
          }).catch(() => {});
        }
        console.log(`✅ Internal notification sent to ${notifyResult.rows.length} staff member(s)`);
      } catch (e) {
        console.warn('⚠️ Internal notification failed:', e.message);
      }
    });

    return res.json({
      success: true,
      message: 'Application submitted successfully! We will review your profile and get in touch.',
      applicationId: newApplicationId
    });

  } catch (error) {
    console.error('❌ Public apply error:', error.message, error.stack);
    return res.status(500).json({ success: false, message: 'Failed to submit application. Please try again.', debug: error.message });
  }
});


// Get all applications for a candidate
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.candidateId || req.user.adminId || req.user.id;

    const result = await pool.query(`
      SELECT 
        ja.application_id,
        ja.job_id,
        ja.status,
        ja.applied_at,
        j.title as job_title,
        j.company,
        j.locations,
        j.job_type,
        j.min_salary,
        j.max_salary,
        j.job_domain,
        j.skills,
        j.selected_image,
        j.description
      FROM job_applications ja
      JOIN jobs_enhanced j ON ja.job_id = j.id
      WHERE ja.user_id = $1
      ORDER BY ja.applied_at DESC
    `, [userId]);

    res.json({ success: true, applications: result.rows });
  } catch (error) {
    console.error('Error fetching applications:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all applications for admin view (enhanced with candidate, job, and account details)
router.get('/admin/list', authenticateToken, async (req, res) => {
  try {
    // Check SuperAdmin status first (this is a separate fast query)
    let isSuperAdmin = req.user.role === 'SuperAdmin' || req.user.role === 'superadmin';
    const filterJobId = req.query.jobId ? parseInt(req.query.jobId) : null;

    // Build query using ONLY verified database columns
    // job_applications: application_id, job_id, candidate_id, user_id, status, applied_at, cover_letter, resume_path
    // candidates: candidate_id, full_name, email, phone_number, created_at, experience_years, current_company, notice_period, expected_ctc, current_ctc, etc.
    // users: id, name, email (admin users — we join if candidate_id links to candidates table first)
    let query;
    const params = [];

    if (isSuperAdmin) {
      // SuperAdmin: get all candidates who have actually applied (INNER JOIN ensures only real applicants)
      if (filterJobId) {
        query = `
          SELECT DISTINCT ON (c.candidate_id)
            c.candidate_id as id,
            ja.job_id,
            COALESCE(cps.current_stage, ja.status, 'Applied') as stage,
            ja.applied_at as date,
            COALESCE(c.source, 'Database') as source,
            c.candidate_id as candidate_id,
            c.full_name as name,
            c.email,
            c.phone_number as phone,
            COALESCE(j.title, 'General Pool') as job_title,
            j.account_id,
            COALESCE(a.account_name, 'N/A') as account_name,
            'Applied' as type,
            COALESCE(c.experience_years, 0) as experience_years,
            c.current_company,
            c.notice_period,
            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            -- Recruiter assignment (latest per candidate across all jobs)
            (SELECT u2.name FROM job_candidate_assignments jca2
             JOIN users u2 ON u2.id = jca2.assigned_recruiter_id
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id
          FROM candidates c
          INNER JOIN job_applications ja ON ja.candidate_id = c.candidate_id AND ja.job_id = $1
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC
        `;
        params.push(filterJobId);
      } else {
        // No job filter — return ALL candidates (including bulk-imported with no applications)
        query = `
          SELECT DISTINCT ON (c.candidate_id)
            c.candidate_id as id,
            ja.job_id,
            COALESCE(cps.current_stage, ja.status, 'Applied') as stage,
            COALESCE(ja.applied_at, c.created_at) as date,
            COALESCE(c.source, 'Database') as source,
            c.candidate_id as candidate_id,
            c.full_name as name,
            c.email,
            c.phone_number as phone,
            COALESCE(j.title, 'General Pool') as job_title,
            j.account_id,
            COALESCE(a.account_name, 'N/A') as account_name,
            'Applied' as type,
            COALESCE(c.experience_years, 0) as experience_years,
            c.current_company,
            c.notice_period,
            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            -- Recruiter assignment (latest per candidate across all jobs)
            (SELECT u2.name FROM job_candidate_assignments jca2
             JOIN users u2 ON u2.id = jca2.assigned_recruiter_id
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2
             WHERE jca2.candidate_id = c.candidate_id
             ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id
          FROM candidates c
          LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY c.candidate_id, ja.applied_at DESC NULLS LAST
        `;
      }
    } else {
      // Regular admin: filter by account, only real applicants
      const userId = req.user.id || req.user.adminId;
      if (filterJobId) {
        query = `
          SELECT
            c.candidate_id as id,
            ja.job_id,
            COALESCE(cps.current_stage, ja.status, 'Applied') as stage,
            ja.applied_at as date,
            COALESCE(c.source, 'Database') as source,
            c.candidate_id as candidate_id,
            c.full_name as name,
            c.email,
            c.phone_number as phone,
            COALESCE(j.title, 'General Pool') as job_title,
            j.account_id,
            COALESCE(a.account_name, 'N/A') as account_name,
            'Applied' as type,
            COALESCE(c.experience_years, 0) as experience_years,
            c.current_company,
            c.notice_period,
            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            (SELECT u2.name FROM job_candidate_assignments jca2 JOIN users u2 ON u2.id = jca2.assigned_recruiter_id WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2 WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id
          FROM candidates c
          INNER JOIN job_applications ja ON ja.candidate_id = c.candidate_id AND ja.job_id = $1
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          WHERE j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $2)
          ORDER BY ja.applied_at DESC
        `;
        params.push(filterJobId, userId);
      } else {
        query = `
          SELECT
            c.candidate_id as id,
            ja.job_id,
            COALESCE(cps.current_stage, ja.status, 'Bulk Import') as stage,
            COALESCE(ja.applied_at, c.created_at) as date,
            COALESCE(c.source, 'Database') as source,
            c.candidate_id as candidate_id,
            c.full_name as name,
            c.email,
            c.phone_number as phone,
            COALESCE(j.title, 'General Pool') as job_title,
            j.account_id,
            COALESCE(a.account_name, 'N/A') as account_name,
            'Applied' as type,
            COALESCE(c.experience_years, 0) as experience_years,
            c.current_company,
            c.notice_period,
            c.expected_ctc::text as expected_ctc,
            c.current_ctc::text as current_ctc,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            (SELECT u2.name FROM job_candidate_assignments jca2 JOIN users u2 ON u2.id = jca2.assigned_recruiter_id WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2 WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id
          FROM candidates c
          LEFT JOIN job_applications ja ON ja.candidate_id = c.candidate_id
          LEFT JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          ORDER BY COALESCE(ja.applied_at, c.created_at) DESC
        `;
        // No params needed — LEFT JOIN shows all candidates regardless of account
      }
    }

    const result = await pool.query(query, params);
    res.json({ success: true, applications: result.rows });

  } catch (error) {
    console.error('Error fetching admin applications:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── GET /by-job/:jobId — Job-specific candidates for the Hiring Pipeline ──────
// Returns candidates who applied to a specific job, with their current pipeline stage
router.get('/by-job/:jobId', authenticateToken, async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role || '';
    const isSuperAdmin = userRole.toLowerCase() === 'superadmin';

    // Verify access: SuperAdmin always allowed; other roles must belong to the job's account
    if (!isSuperAdmin) {
      const roleLC = userRole.toLowerCase();
      // Recruiters, HR, Interviewers, Sales, Admin — check account membership OR assigned to this job
      const access = await pool.query(
        `SELECT 1 FROM jobs_enhanced j
         WHERE j.id = $1
         AND (
           j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $2)
           OR EXISTS (
             SELECT 1 FROM job_candidate_assignments jca
             WHERE jca.job_id = $1 AND jca.assigned_recruiter_id = $2
           )
         )
         LIMIT 1`,
        [parseInt(jobId), userId]
      );
      if (access.rows.length === 0) {
        return res.status(403).json({ success: false, message: 'Access denied to this job.' });
      }
    }

    const result = await pool.query(
      `SELECT
          c.candidate_id,
          c.full_name,
          c.email,
          c.phone_number,
          c.experience_years,
          c.current_company,
          c.notice_period,
          c.expected_ctc::text as expected_ctc,
          c.current_ctc::text as current_ctc,
          c.city as location,
          c.gender,
          c.marital_status,
          c.created_at,
          c.updated_at,
          ja.job_id,
          ja.application_id,
          ja.applied_at,
          COALESCE(ja.resume_path, c.resume_link) as resume_path,
          ja.resume_score,
          ja.extracted_skills,
          COALESCE(cps.current_stage, 'Applied') as current_stage,
          COALESCE(cps.stage_history, '[]'::jsonb) as stage_history,
          'active' as pipeline_status,
          -- Recruiter assignment for this candidate on this job
          jca.assigned_recruiter_id,
          u.name as assigned_recruiter_name,
          -- Enhanced recruiter tracking with assignment method
          crh.assignment_method as recruiter_assignment_method
       FROM job_applications ja
       JOIN candidates c ON c.candidate_id = ja.candidate_id
       LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = ja.candidate_id
       LEFT JOIN job_candidate_assignments jca ON jca.job_id = ja.job_id AND jca.candidate_id = ja.candidate_id
       LEFT JOIN users u ON u.id = jca.assigned_recruiter_id
       LEFT JOIN LATERAL (
         SELECT assignment_method 
         FROM candidate_recruiter_history 
         WHERE candidate_id = ja.candidate_id AND job_id = ja.job_id 
         ORDER BY assigned_at DESC 
         LIMIT 1
       ) crh ON true
       WHERE ja.job_id = $1
       ORDER BY ja.applied_at DESC`,
      [parseInt(jobId)]
    );

    // Map DB rows to the format expected by the frontend Candidate type
    const candidates = result.rows.map(row => {
      console.log(`[by-job] Candidate ${row.candidate_id}: resume_path="${row.resume_path}"`);
      
      return {
      id: row.candidate_id,
      candidate_id: row.candidate_id,
      jobId: String(row.job_id),
      job_id: row.job_id,
      name: row.full_name || 'Unknown',
      full_name: row.full_name,
      email: row.email || '',
      phone: row.phone_number || '',
      phone_number: row.phone_number,
      currentStage: row.current_stage || 'Applied',
      current_stage: row.current_stage || 'Applied',
      stage: row.current_stage || 'Applied',
      status: row.pipeline_status === 'on_hold' ? 'On Hold' : 'Active',
      appliedDate: row.applied_at,
      applied_at: row.applied_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      experience: row.experience_years ? `${row.experience_years} Years` : '0 Years',
      experience_years: row.experience_years,
      location: row.location || '',
      city: row.location,
      currentCompany: row.current_company || '',
      current_company: row.current_company,
      noticePeriod: row.notice_period || '',
      gender: row.gender || '',
      maritalStatus: row.marital_status || '',
      resumeUrl: row.resume_path || null,
      resume_path: row.resume_path,
      resumeScore: row.resume_score || 0,
      skills: Array.isArray(row.extracted_skills) ? row.extracted_skills : (row.extracted_skills ? row.extracted_skills : []),
      hiringManagerId: '',
      hiringManager: 'Not Assigned',
      jobTitle: '',
      department: '',
      source: 'Applied',
      lastUpdateDate: row.updated_at,
      createdBy: 'system',
      updatedBy: 'system',
      version: 1,
      isOnHold: row.pipeline_status === 'on_hold',
      cvStatusRecruiter: 'Pending',
      cvStatusHM: 'Pending',
      interviews: { l1: {}, l2: {}, l3: {}, l4: {}, hr: {}, management: {} },
      ctc: {
        current: parseFloat(row.current_ctc) || 0,
        expected: parseFloat(row.expected_ctc) || 0,
        currency: 'INR'
      },
      noticePeriodText: row.notice_period || '',
      // Stage history from candidate_pipeline_stages (stacked feedback)
      stageHistory: Array.isArray(row.stage_history) ? row.stage_history : [],
      // Recruiter assignment — persisted in job_candidate_assignments
      assignedRecruiters: row.assigned_recruiter_id
        ? [{ recruiterId: row.assigned_recruiter_id, recruiterName: row.assigned_recruiter_name || 'Recruiter' }]
        : [],
      // Enhanced recruiter tracking with assignment method
      currentRecruiter: row.assigned_recruiter_id
        ? {
            recruiterId: row.assigned_recruiter_id,
            recruiterName: row.assigned_recruiter_name || 'Recruiter',
            assignmentMethod: row.recruiter_assignment_method || 'admin'
          }
        : null,
      comments: []
    };
    });

    console.log(`[by-job] Returning ${candidates.length} candidates for job ${jobId}`);
    res.json({ success: true, candidates, total: candidates.length });
  } catch (error) {
    console.error('[jobApplications] GET /by-job/:jobId error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


// Apply for a job
router.post('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.candidateId || req.user.adminId || req.user.id;
    const { jobId, coverLetter, resumePath } = req.body;

    if (!jobId) {
      return res.status(400).json({ success: false, error: 'Job ID is required' });
    }

    // Check if job exists and is published
    const jobCheck = await pool.query(
      'SELECT id, status FROM jobs_enhanced WHERE id = $1',
      [jobId]
    );

    if (jobCheck.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Job not found' });
    }

    if (jobCheck.rows[0].status !== 'Published' && jobCheck.rows[0].status !== 'active') {
      return res.status(400).json({ success: false, error: 'Job is not available for applications' });
    }

    // Check if already applied
    const existingApp = await pool.query(
      'SELECT application_id FROM job_applications WHERE job_id = $1 AND user_id = $2',
      [jobId, userId]
    );

    if (existingApp.rows.length > 0) {
      return res.status(400).json({ success: false, error: 'You have already applied for this job' });
    }

    // Create application
    const result = await pool.query(`
      INSERT INTO job_applications (job_id, candidate_id, user_id, cover_letter, resume_path, status, applied_at)
      VALUES ($1, $2, $2, $3, $4, 'submitted', CURRENT_TIMESTAMP)
      RETURNING application_id, applied_at
    `, [jobId, userId, coverLetter, resumePath]);

    // Auto-init pipeline stage so candidate appears in the hiring board
    const initHistory = JSON.stringify([{
      fromStage: 'Applied',
      toStage: 'Applied',
      timestamp: new Date().toISOString(),
      changedBy: 'System',
      reason: 'Application submitted'
    }]);
    await pool.query(
      `INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at)
       VALUES ($1, $2, 'Applied', $3::jsonb, NOW())
       ON CONFLICT (job_id, candidate_id) DO NOTHING`,
      [jobId, userId, initHistory]
    );

    res.json({
      success: true,
      message: 'Application submitted successfully',
      applicationId: result.rows[0].application_id,
      appliedAt: result.rows[0].applied_at
    });

  } catch (error) {
    console.error('Error submitting application:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Check if user has applied for a job
router.get('/check/:jobId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.candidateId || req.user.adminId || req.user.id;
    const { jobId } = req.params;

    const result = await pool.query(
      'SELECT application_id, status, applied_at FROM job_applications WHERE job_id = $1 AND user_id = $2',
      [jobId, userId]
    );

    res.json({
      success: true,
      hasApplied: result.rows.length > 0,
      application: result.rows[0] || null
    });
  } catch (error) {
    console.error('Error checking application:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Withdraw application
router.delete('/:jobId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.candidateId || req.user.adminId || req.user.id;
    const { jobId } = req.params;

    const result = await pool.query(
      'DELETE FROM job_applications WHERE job_id = $1 AND user_id = $2 RETURNING application_id',
      [jobId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Application not found' });
    }

    res.json({ success: true, message: 'Application withdrawn successfully' });
  } catch (error) {
    console.error('Error withdrawing application:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
