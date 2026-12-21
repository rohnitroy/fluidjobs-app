const express = require('express');
const multer = require('multer');
const path = require('path');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const axios = require('axios');
const pdfParse = require('pdf-parse');
const router = express.Router();
const { sendApplicationConfirmation, sendStageUpdate } = require('../utils/emailTemplates');
const { parseAndAnalyzeResume } = require('../services/sarvamVisionService');
const { notifyCallingAgent } = require('../utils/callingAgent');

// Helper: Get IP address from request
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.connection?.remoteAddress || req.socket?.remoteAddress || req.ip || '';
}

// Helper: Resolve IP to location using free ip-api.com (non-blocking, best-effort)
async function getLocationFromIp(ip) {
  try {
    // Skip private/localhost IPs
    if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
      return null;
    }
    const response = await axios.get(`http://ip-api.com/json/${ip}?fields=status,city,regionName,country`, { timeout: 3000 });
    if (response.data && response.data.status === 'success') {
      const { city, regionName, country } = response.data;
      return [city, regionName, country].filter(Boolean).join(', ');
    }
    return null;
  } catch (err) {
    console.warn('[IP Geolocation] Failed to resolve IP:', err.message);
    return null;
  }
}

async function analyzeResumeInBackground(applicationId, fileBuffer, jobId) {
  const startTime = Date.now();
  let logId = null;
  
  try {
    // Get candidate_id for logging
    const appInfo = await pool.query(
      `SELECT candidate_id FROM job_applications WHERE application_id = $1`,
      [applicationId]
    );
    const candidateId = appInfo.rows[0]?.candidate_id;

    // Create initial log entry
    const logResult = await pool.query(
      `INSERT INTO resume_analysis_logs 
       (application_id, candidate_id, job_id, status, step, pdf_size, sarvam_enabled, has_api_key, started_at)
       VALUES ($1, $2, $3, 'started', 'initialization', $4, $5, $6, NOW())
       RETURNING id`,
      [
        applicationId,
        candidateId,
        jobId,
        fileBuffer?.length || 0,
        process.env.SARVAM_VISION_ENABLED === 'true',
        !!process.env.SARVAM_API_KEY
      ]
    );
    logId = logResult.rows[0].id;

    if (!process.env.SARVAM_API_KEY) {
      await pool.query(
        `UPDATE resume_analysis_logs 
         SET status = 'error', step = 'api_key_check', error_message = 'SARVAM_API_KEY not set', completed_at = NOW(), duration_ms = $1
         WHERE id = $2`,
        [Date.now() - startTime, logId]
      );
      console.warn(`⚠️ SARVAM_API_KEY not set — skipping resume analysis for application #${applicationId}`);
      return;
    }

    // Update: Fetching job details
    await pool.query(
      `UPDATE resume_analysis_logs SET step = 'fetching_job_details' WHERE id = $1`,
      [logId]
    );

    const jobResult = await pool.query(
      `SELECT title, description, skills FROM jobs_enhanced WHERE id = $1`,
      [jobId]
    );
    const job = jobResult.rows[0] || {};

    console.log(`🔍 Analyzing resume for application #${applicationId} (job: ${job.title})`);

    // Update: Starting analysis
    await pool.query(
      `UPDATE resume_analysis_logs SET step = 'parsing_resume', status = 'pdf_extraction' WHERE id = $1`,
      [logId]
    );

    // Use Vision API if enabled, falls back to pdf-parse automatically
    const result = await parseAndAnalyzeResume(
      fileBuffer,
      job.title || '',
      job.description || '',
      async (buf) => {
        const pdfData = await pdfParse(buf);
        return pdfData.text || '';
      },
      logId // Pass logId for internal logging
    );

    if (!result) {
      await pool.query(
        `UPDATE resume_analysis_logs 
         SET status = 'error', step = 'analysis_failed', error_message = 'No result returned from analysis', completed_at = NOW(), duration_ms = $1
         WHERE id = $2`,
        [Date.now() - startTime, logId]
      );
      console.warn(`⚠️ Resume analysis returned no result for application #${applicationId}`);
      return;
    }

    // Update: Saving results
    await pool.query(
      `UPDATE resume_analysis_logs SET step = 'saving_results', status = 'llm_success' WHERE id = $1`,
      [logId]
    );

    await pool.query(
      `UPDATE job_applications
       SET resume_score    = $1,
           extracted_skills = $2,
           matched_skills   = $3,
           missing_skills   = $4,
           ai_summary       = $5
       WHERE application_id = $6`,
      [
        result.score || 0,
        JSON.stringify(result.skills || []),
        JSON.stringify(result.matched_skills || []),
        JSON.stringify(result.missing_skills || []),
        result.summary || null,
        applicationId
      ]
    );

    // Mark as completed
    await pool.query(
      `UPDATE resume_analysis_logs 
       SET status = 'completed', 
           step = 'done',
           resume_score = $1,
           skills_count = $2,
           matched_skills_count = $3,
           missing_skills_count = $4,
           completed_at = NOW(),
           duration_ms = $5
       WHERE id = $6`,
      [
        result.score || 0,
        (result.skills || []).length,
        (result.matched_skills || []).length,
        (result.missing_skills || []).length,
        Date.now() - startTime,
        logId
      ]
    );

    console.log(`✅ Resume analyzed for application #${applicationId}: score=${result.score}, skills=${(result.skills || []).length}`);
  } catch (err) {
    console.warn(`⚠️ Resume analysis failed for application #${applicationId}:`, err.message);
    
    // Log the error
    if (logId) {
      await pool.query(
        `UPDATE resume_analysis_logs 
         SET status = 'error', 
             error_message = $1,
             error_stack = $2,
             completed_at = NOW(),
             duration_ms = $3
         WHERE id = $4`,
        [err.message, err.stack, Date.now() - startTime, logId]
      ).catch(e => console.error('Failed to log error:', e));
    }
  }
}

// ── Multer setup for public CV uploads — memory storage → MinIO ───────────────
const { uploadApplicationCV } = require('../services/cloudinaryService');

const cvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf|doc|docx/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF, DOC, DOCX files allowed'));
  }
});

async function uploadCvToCloudinary(file) {
  console.log('[uploadCvToCloudinary] 📤 Starting upload:', file.originalname, file.size, 'bytes');
  const url = await uploadApplicationCV(file);
  console.log('[uploadCvToCloudinary] ✅ Cloudinary upload SUCCESS:', url);
  return url;
}

/**
 * Upload CV to Cloudinary with detailed logging
 * ALWAYS uploads to Cloudinary first - no silent failures
 */
async function safeUploadCvToCloudinary(file) {
  console.log(`[safeUploadCvToCloudinary] 📤 Starting upload for: ${file.originalname} (${file.size} bytes)`);
  
  try {
    const url = await uploadCvToCloudinary(file);
    console.log(`[safeUploadCvToCloudinary] ✅ SUCCESS - Cloudinary URL: ${url}`);
    return url;
  } catch (err) {
    console.error('[safeUploadCvToCloudinary] ❌ CLOUDINARY UPLOAD FAILED');
    console.error('[safeUploadCvToCloudinary] Error details:', {
      message: err.message,
      stack: err.stack,
      fileName: file.originalname,
      fileSize: file.size,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      hasApiKey: !!process.env.CLOUDINARY_API_KEY,
      hasApiSecret: !!process.env.CLOUDINARY_API_SECRET
    });
    
    // DO NOT fall back to local storage - throw error so user knows upload failed
    throw new Error(`Resume upload failed: ${err.message}. Please try again or contact support.`);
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
      gender, maritalStatus, linkedinUrl,
      experience, currentlyWorking,
      currentCompany, noticePeriod, currentCTC,
      lastCompany, joiningDate, lastCTC,
      expectedCTC, currentCity, workMode, jobProfile, referredBy, source
    } = req.body;

    // Validate required fields
    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ success: false, message: 'Email is required.' });
    }
    if (!phone || !phone.trim()) {
      return res.status(400).json({ success: false, message: 'Phone number is required.' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format.' });
    }

    // Validate phone format: 10 digits, optionally after a +country code (the careers form sends "+91XXXXXXXXXX")
    const phoneDigits = phone.replace(/\D/g, '');
    const hasCountryCode = phone.trim().startsWith('+') && phoneDigits.length > 10 && phoneDigits.length <= 13;
    if (phoneDigits.length !== 10 && !hasCountryCode) {
      return res.status(400).json({ success: false, message: 'Phone number must be exactly 10 digits.' });
    }

    // Reject obviously fake phone numbers
    if (/^(\d)\1{9}$/.test(phoneDigits) || phoneDigits === '1234567890' || phoneDigits === '0987654321') {
      return res.status(400).json({ success: false, message: 'Please enter a valid phone number.' });
    }

    // Capture IP address and resolve to location (non-blocking)
    const clientIp = getClientIp(req);
    const ipLocationPromise = getLocationFromIp(clientIp);

    // General application (no specific job) — store candidate only, no job_applications record
    if (!jobId) {
      const resumePath = req.file ? await safeUploadCvToCloudinary(req.file) : null;
      const expectedCTCNum = expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null;
      const currentCTCNum = currentCTC ? parseFloat(String(currentCTC).replace(/[^0-9.]/g, '')) : null;
      const lastCTCNum = lastCTC ? parseFloat(String(lastCTC).replace(/[^0-9.]/g, '')) : null;
      const currentlyEmployedBool = currentlyWorking === 'yes' ? true : (currentlyWorking === 'no' ? false : null);

      let candidateId;
      const existing = await pool.query(
        `SELECT candidate_id FROM candidates WHERE LOWER(email) = LOWER($1)`,
        [email]
      );
      if (existing.rows.length > 0) {
        candidateId = existing.rows[0].candidate_id;
        // Update with latest info
        await pool.query(
          `UPDATE candidates SET
            full_name = COALESCE($1, full_name),
            phone_number = COALESCE($2, phone_number),
            gender = COALESCE($3, gender),
            marital_status = COALESCE($4, marital_status),
            linkedin_url = COALESCE($5, linkedin_url),
            current_company = CASE WHEN $6 = true THEN COALESCE($7, current_company) ELSE current_company END,
            notice_period = CASE WHEN $6 = true THEN COALESCE($8, notice_period) ELSE notice_period END,
            current_ctc = COALESCE($9, current_ctc),
            last_company = CASE WHEN $6 = false THEN COALESCE($10, last_company) ELSE last_company END,
            last_ctc = COALESCE($11, last_ctc),
            currently_employed = COALESCE($12, currently_employed),
            city = COALESCE($13, city),
            work_mode = COALESCE($14, work_mode),
            experience_years = COALESCE($15, experience_years),
            expected_ctc = COALESCE($16, expected_ctc),
            joining_date = COALESCE($17, joining_date),
            job_profile = COALESCE($18, job_profile),
            resume_link = COALESCE($19, resume_link),
            referred_by = COALESCE($20, referred_by),
            source = COALESCE($21, source),
            updated_at = CURRENT_TIMESTAMP
           WHERE candidate_id = $22`,
          [
            fullName, phone, gender || null, maritalStatus || null, linkedinUrl || null,
            currentlyEmployedBool, currentCompany || null, noticePeriod || null, currentCTCNum,
            lastCompany || null, lastCTCNum, currentlyEmployedBool, currentCity || null, workMode || null,
            experience ? parseFloat(experience) : null, expectedCTCNum, joiningDate || null,
            jobProfile || null, resumePath, referredBy || null, source || 'Direct', candidateId
          ]
        ).catch(e => console.warn('[public-apply] General Apply UPDATE fallback failed:', e.message));
      } else {
        const { generateCandidateId } = require('../utils/candidateIdGenerator');
        const newId = await generateCandidateId('General Application');
        try {
          await pool.query(
            `INSERT INTO candidates (
              candidate_id, full_name, email, phone_number, gender, marital_status, linkedin_url,
              currently_employed, current_company, notice_period, current_ctc, last_company, last_ctc,
              city, work_mode, work_status, experience_years, expected_ctc, joining_date, job_profile, resume_link, referred_by, source, created_at, updated_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Active',$16,$17,$18,$19,$20,$21,$22,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
            [
              newId, fullName, email.toLowerCase(), phone, gender || null, maritalStatus || null, linkedinUrl || null,
              currentlyEmployedBool, currentCompany || null, noticePeriod || null, currentCTCNum, lastCompany || null, lastCTCNum,
              currentCity || null, workMode || null, experience ? parseFloat(experience) : null,
              expectedCTCNum, joiningDate || null, jobProfile || null, resumePath, referredBy || null, source || 'Direct'
            ]
          );
        } catch (insertErr) {
          console.warn('[public-apply] General Apply INSERT fallback (no new cols):', insertErr.message);
          await pool.query(
            `INSERT INTO candidates (
              candidate_id, full_name, email, phone_number, gender, marital_status, linkedin_url,
              currently_employed, current_company, notice_period, current_ctc, last_company, last_ctc,
              city, work_mode, work_status, experience_years, expected_ctc, joining_date, source, created_at, updated_at
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Active',$16,$17,$18,$19,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
            [
              newId, fullName, email.toLowerCase(), phone, gender || null, maritalStatus || null, linkedinUrl || null,
              currentlyEmployedBool, currentCompany || null, noticePeriod || null, currentCTCNum, lastCompany || null, lastCTCNum,
              currentCity || null, workMode || null, experience ? parseFloat(experience) : null,
              expectedCTCNum, joiningDate || null, source || 'Direct'
            ]
          );
        }
        candidateId = newId;
      }
      console.log(`✅ General application: ${fullName} (${email}) → candidate ${candidateId}`);

      // Store IP location (non-blocking)
      ipLocationPromise.then(ipLocation => {
        pool.query(
          `UPDATE candidates SET ip_location = COALESCE($1, ip_location), ip_address = COALESCE($2, ip_address) WHERE candidate_id = $3`,
          [ipLocation, clientIp, candidateId]
        ).catch(e => console.warn('[public-apply] IP location update failed:', e.message));
      });

      // ── Email automation for General Application (non-blocking) ──
      setImmediate(async () => {
        try {
          const { sendApplicationConfirmation } = require('../utils/emailTemplates');
          await sendApplicationConfirmation(email, fullName, jobProfile || 'General Application', 'Fluid.live');
          console.log(`✅ General application confirmation sent to ${email}`);
        } catch (e) {
          console.warn('⚠️ General confirmation email failed:', e.message);
        }

        try {
          const notifyResult = await pool.query(`
            SELECT DISTINCT email, name, role FROM users
            WHERE role IN ('SuperAdmin', 'Admin') AND email IS NOT NULL AND email != '' AND (is_active = true OR is_active IS NULL) LIMIT 20
          `);
          const { sendEmail } = require('../utils/emailService');
          const { buildNewApplicationHtml } = require('../utils/emailTemplates');
          const dashboardUrl = process.env.FRONTEND_URL || 'https://fluidjobs.ai';
          for (const staff of notifyResult.rows) {
            await sendEmail({
              to: staff.email,
              subject: `New General Application: ${fullName}`,
              html: buildNewApplicationHtml({
                fullName,
                email,
                phone,
                experience,
                currentCompany: currentCompany || lastCompany,
                location: currentCity,
                jobTitle: jobProfile || 'General Application',
                appliedAt: new Date(),
                resumeUrl: resumePath ? (resumePath.startsWith('http') ? resumePath : `${process.env.BACKEND_URL || 'https://api.fluidjobs.ai'}${resumePath}`) : null,
                dashboardUrl
              })
            }).catch(e => console.warn('Admin notification failed:', e.message));
          }
        } catch (e) {
          console.warn('Admin notification query failed:', e.message);
        }
      });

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
      // Update existing candidate - try with all columns including job_profile
      try {
        const lastCTCNum = lastCTC ? parseFloat(String(lastCTC).replace(/[^0-9.]/g, '')) : null;
        const currentlyEmployedBool = currentlyWorking === 'yes' ? true : (currentlyWorking === 'no' ? false : null);
        
        await pool.query(
          `UPDATE candidates SET
            full_name = COALESCE($1, full_name),
            phone_number = COALESCE($2, phone_number),
            gender = COALESCE($3, gender),
            marital_status = COALESCE($4, marital_status),
            linkedin_url = COALESCE($5, linkedin_url),
            current_company = CASE WHEN $6 = true THEN $7 ELSE current_company END,
            notice_period = CASE WHEN $6 = true THEN $8 ELSE notice_period END,
            current_ctc = COALESCE($9, current_ctc),
            last_company = CASE WHEN $6 = false THEN $10 ELSE last_company END,
            last_ctc = COALESCE($11, last_ctc),
            currently_employed = COALESCE($12, currently_employed),
            city = COALESCE($13, city),
            work_mode = COALESCE($14, work_mode),
            experience_years = COALESCE($15, experience_years),
            expected_ctc = COALESCE($16, expected_ctc),
            joining_date = COALESCE($17, joining_date),
            job_profile = COALESCE($18, job_profile),
            referred_by = COALESCE($19, referred_by),
            source = COALESCE($20, source),
            updated_at = CURRENT_TIMESTAMP
           WHERE candidate_id = $21`,
          [
            fullName,
            phone,
            gender,
            maritalStatus,
            linkedinUrl,
            currentlyEmployedBool,
            currentlyWorking === 'yes' ? currentCompany : null,
            currentlyWorking === 'yes' ? noticePeriod : null,
            currentCTC ? parseFloat(String(currentCTC).replace(/[^0-9.]/g, '')) : null,
            currentlyWorking === 'no' ? lastCompany : null,
            lastCTCNum,
            currentlyEmployedBool,
            currentCity,
            workMode,
            experience ? parseFloat(experience) : null,
            expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null,
            joiningDate,
            jobProfile || null,
            referredBy || null,
            source || 'Direct',
            candidateId
          ]
        );
      } catch (updateErr) {
        // If job_profile column doesn't exist, fall back without it
        console.warn('[public-apply] job_profile column not available, using fallback update:', updateErr.message);
        try {
          const lastCTCNum = lastCTC ? parseFloat(String(lastCTC).replace(/[^0-9.]/g, '')) : null;
          const currentlyEmployedBool = currentlyWorking === 'yes' ? true : (currentlyWorking === 'no' ? false : null);
          
          await pool.query(
            `UPDATE candidates SET
              full_name = COALESCE($1, full_name),
              phone_number = COALESCE($2, phone_number),
              gender = COALESCE($3, gender),
              marital_status = COALESCE($4, marital_status),
              linkedin_url = COALESCE($5, linkedin_url),
              current_company = CASE WHEN $6 = true THEN $7 ELSE current_company END,
              notice_period = CASE WHEN $6 = true THEN $8 ELSE notice_period END,
              current_ctc = COALESCE($9, current_ctc),
              last_company = CASE WHEN $6 = false THEN $10 ELSE last_company END,
              last_ctc = COALESCE($11, last_ctc),
              currently_employed = COALESCE($12, currently_employed),
              city = COALESCE($13, city),
              work_mode = COALESCE($14, work_mode),
              experience_years = COALESCE($15, experience_years),
              expected_ctc = COALESCE($16, expected_ctc),
              joining_date = COALESCE($17, joining_date),
              updated_at = CURRENT_TIMESTAMP
             WHERE candidate_id = $18`,
            [
              fullName,
              phone,
              gender,
              maritalStatus,
              linkedinUrl,
              currentlyEmployedBool,
              currentlyWorking === 'yes' ? currentCompany : null,
              currentlyWorking === 'yes' ? noticePeriod : null,
              currentCTC ? parseFloat(String(currentCTC).replace(/[^0-9.]/g, '')) : null,
              currentlyWorking === 'no' ? lastCompany : null,
              lastCTCNum,
              currentlyEmployedBool,
              currentCity,
              workMode,
              experience ? parseFloat(experience) : null,
              expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null,
              joiningDate,
              candidateId
            ]
          );
        } catch (fallbackErr) {
          // Final fallback: basic update
          console.warn('[public-apply] Using basic update fallback:', fallbackErr.message);
          await pool.query(
            `UPDATE candidates SET
              full_name = COALESCE($1, full_name),
              phone_number = COALESCE($2, phone_number),
              updated_at = CURRENT_TIMESTAMP
             WHERE candidate_id = $3`,
            [fullName, phone, candidateId]
          );
        }
      }
    } else {
      // Create new candidate record from form data
      const { generateCandidateId } = require('../utils/candidateIdGenerator');
      const newId = await generateCandidateId(job.title);
      const currentCTCNum = currentCTC ? parseFloat(String(currentCTC).replace(/[^0-9.]/g, '')) : null;
      const expectedCTCNum = expectedCTC ? parseFloat(String(expectedCTC).replace(/[^0-9.]/g, '')) : null;
      const lastCTCNum = lastCTC ? parseFloat(String(lastCTC).replace(/[^0-9.]/g, '')) : null;
      const currentlyEmployedBool = currentlyWorking === 'yes' ? true : (currentlyWorking === 'no' ? false : null);

      // Try INSERT with all columns including job_profile
      try {
        await pool.query(
          `INSERT INTO candidates (
            candidate_id, full_name, email, phone_number,
            gender, marital_status, linkedin_url,
            current_company, notice_period,
            current_ctc, last_ctc, last_company, currently_employed,
            city, work_mode, work_status,
            experience_years, expected_ctc, joining_date,
            job_profile, referred_by, source, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4,
            $5, $6, $7,
            $8, $9,
            $10, $11, $12, $13,
            $14, $15, 'Active',
            $16, $17, $18,
            $19, $20, $21, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )`,
          [
            newId,
            fullName,
            email.toLowerCase(),
            phone,
            gender || null,
            maritalStatus || null,
            linkedinUrl || null,
            currentlyWorking === 'yes' ? (currentCompany || null) : null,
            currentlyWorking === 'yes' ? (noticePeriod || null) : null,
            currentCTCNum,
            lastCTCNum,
            currentlyWorking === 'no' ? (lastCompany || null) : null,
            currentlyEmployedBool,
            currentCity || null,
            workMode || null,
            experience ? parseFloat(experience) : null,
            expectedCTCNum,
            joiningDate || null,
            jobProfile || null,
            referredBy || null,
            source || 'Direct'
          ]
        );
      } catch (insertErr) {
        // If job_profile column doesn't exist, fall back without it
        console.warn('[public-apply] job_profile column not available, using fallback insert:', insertErr.message);
        try {
          await pool.query(
            `INSERT INTO candidates (
              candidate_id, full_name, email, phone_number,
              gender, marital_status, linkedin_url,
              current_company, notice_period,
              current_ctc, last_ctc, last_company, currently_employed,
              city, work_mode, work_status,
              experience_years, expected_ctc, joining_date,
              source, created_at, updated_at
            ) VALUES (
              $1, $2, $3, $4,
              $5, $6, $7,
              $8, $9,
              $10, $11, $12, $13,
              $14, $15, 'Active',
              $16, $17, $18,
              $19, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )`,
            [
              newId,
              fullName,
              email.toLowerCase(),
              phone,
              gender || null,
              maritalStatus || null,
              linkedinUrl || null,
              currentlyWorking === 'yes' ? (currentCompany || null) : null,
              currentlyWorking === 'yes' ? (noticePeriod || null) : null,
              currentCTCNum,
              lastCTCNum,
              currentlyWorking === 'no' ? (lastCompany || null) : null,
              currentlyEmployedBool,
              currentCity || null,
              workMode || null,
              experience ? parseFloat(experience) : null,
              expectedCTCNum,
              joiningDate || null,
              source || 'Direct'
            ]
          );
        } catch (fallbackErr) {
          // Final fallback: basic insert
          console.warn('[public-apply] Using basic insert fallback:', fallbackErr.message);
          await pool.query(
            `INSERT INTO candidates (
              candidate_id, full_name, email, phone_number,
              gender, marital_status,
              current_company, notice_period,
              city, work_mode, work_status,
              experience_years, expected_ctc, joining_date,
              source, created_at, updated_at
            ) VALUES (
              $1, $2, $3, $4,
              $5, $6,
              $7, $8,
              $9, $10, 'Active',
              $11, $12, $13,
              $14, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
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
              currentCity || null,
              workMode || null,
              experience ? parseFloat(experience) : null,
              expectedCTCNum,
              joiningDate || null,
              source || 'Direct'
            ]
          );
        }
      }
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
    const resumePath = req.file ? await safeUploadCvToCloudinary(req.file) : null;

    // Also update the candidate's resume_link so View Resume works everywhere
    if (resumePath) {
      await pool.query(
        'UPDATE candidates SET resume_link = $1 WHERE candidate_id = $2',
        [resumePath, candidateId]
      ).catch(e => console.error('[public-apply] ? Could not update resume_link:', e.message, e.stack));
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

    // 7. Store IP-based location (non-blocking)
    ipLocationPromise.then(ipLocation => {
      pool.query(
        `UPDATE candidates SET ip_location = COALESCE($1, ip_location), ip_address = COALESCE($2, ip_address) WHERE candidate_id = $3`,
        [ipLocation, clientIp, candidateId]
      ).catch(e => console.warn('[public-apply] IP location update failed:', e.message));
    });

    // Background: analyze resume and score it against the JD (non-blocking)
    if (req.file && req.file.buffer) {
      setImmediate(() => analyzeResumeInBackground(newApplicationId, req.file.buffer, parseInt(jobId)));
    }

    // AI verification call to confirm the application details (non-blocking)
    notifyCallingAgent(candidateId, parseInt(jobId), 'applied');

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
        // 2. Internal notification — only users assigned to the job's account
        const notifyResult = await pool.query(`
          SELECT DISTINCT u.email, u.name, u.role
          FROM users u
          JOIN account_users au ON au.user_id = u.id
          JOIN jobs_enhanced j ON j.account_id = au.account_id
          WHERE j.id = $1
            AND u.role IN ('SuperAdmin', 'Admin', 'Recruiter', 'HR')
            AND u.email IS NOT NULL
            AND u.email != ''
            AND (u.is_active = true OR u.is_active IS NULL)
          LIMIT 50
        `, [parseInt(jobId)]);

        const summary = [
          experience ? `${experience} yrs experience` : null,
          currentCompany || lastCompany ? `at ${currentCompany || lastCompany}` : null,
          currentCity ? `based in ${currentCity}` : null,
          noticePeriod ? `notice: ${noticePeriod}` : null,
        ].filter(Boolean).join(' · ');

        const { sendEmail } = require('../utils/emailService');
        const { buildNewApplicationHtml } = require('../utils/emailTemplates');
        const dashboardUrl = process.env.FRONTEND_URL || 'https://fluidjobs.ai';
        for (const staff of notifyResult.rows) {
          await sendEmail({
            to: staff.email,
            subject: `New Application: ${fullName} — ${job.title}`,
            html: buildNewApplicationHtml({
              fullName,
              email,
              phone,
              experience,
              currentCompany: currentCompany || lastCompany,
              location: currentCity,
              jobTitle: job.title,
              appliedAt: new Date(),
              resumeUrl: resumePath ? (resumePath.startsWith('http') ? resumePath : `${process.env.BACKEND_URL || 'https://api.fluidjobs.ai'}${resumePath}`) : null,
              dashboardUrl
            })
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
            c.last_ctc::text as last_ctc,
            c.last_company,
            c.currently_employed,
            c.linkedin_url,
            c.gender,
            c.marital_status,
            c.work_mode,
            c.city as location,
            c.joining_date,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            COALESCE(ja.resume_score, 0) as resume_score,
            ja.extracted_skills,
            ja.matched_skills,
            ja.missing_skills,
            ja.ai_summary,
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
            c.last_ctc::text as last_ctc,
            c.last_company,
            c.currently_employed,
            c.linkedin_url,
            c.gender,
            c.marital_status,
            c.work_mode,
            c.city as location,
            c.joining_date,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            COALESCE(ja.resume_score, 0) as resume_score,
            ja.extracted_skills,
            ja.matched_skills,
            ja.missing_skills,
            ja.ai_summary,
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
            c.source as source,
            c.referred_by,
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
            c.gender,
            c.marital_status,
            c.work_mode,
            c.city as location,
            c.joining_date,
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
            c.source as source,
            c.referred_by,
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
            c.gender,
            c.marital_status,
            c.work_mode,
            c.city as location,
            c.joining_date,
            COALESCE(ja.resume_path, c.resume_link) as resume_path,
            (SELECT u2.name FROM job_candidate_assignments jca2 JOIN users u2 ON u2.id = jca2.assigned_recruiter_id WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_name,
            (SELECT jca2.assigned_recruiter_id FROM job_candidate_assignments jca2 WHERE jca2.candidate_id = c.candidate_id ORDER BY jca2.assigned_at DESC LIMIT 1) as assigned_recruiter_id
          FROM candidates c
          INNER JOIN job_applications ja ON ja.candidate_id = c.candidate_id
          INNER JOIN jobs_enhanced j ON ja.job_id = j.id
          LEFT JOIN accounts a ON j.account_id = a.account_id
          LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = ja.job_id AND cps.candidate_id = c.candidate_id
          WHERE j.account_id IN (SELECT account_id FROM account_users WHERE user_id = $1)
          ORDER BY COALESCE(ja.applied_at, c.created_at) DESC
        `;
        params.push(userId);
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
          c.current_salary,
          c.expected_salary,
          c.linkedin_url,
          c.city as location,
          c.ip_location,
          c.ip_address,
          c.gender,
          c.marital_status,
          c.last_company,
          c.last_ctc::text as last_ctc,
          c.work_mode,
          c.joining_date,
          c.source,
          c.referred_by,
          c.created_at,
          c.updated_at,
          ja.job_id,
          ja.application_id,
          ja.applied_at,
          COALESCE(ja.resume_path, c.resume_link) as resume_path,
          COALESCE(ad.resume_score, ja.resume_score, 0) as resume_score,
          COALESCE(ad.matched_skills, '{}'::text[]) as extracted_skills,
          COALESCE(ad.matched_skills, '{}'::text[]) as matched_skills,
          COALESCE(ad.missing_skills, '{}'::text[]) as missing_skills,
          COALESCE(ad.analysis_summary, ja.ai_summary) as ai_summary,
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
       LEFT JOIN ai_data ad ON ad.candidate_id = ja.candidate_id AND ad.job_id = ja.job_id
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
      experienceYears: row.experience_years,
      location: row.location || '',
      city: row.location,
      currentCompany: row.current_company || '',
      current_company: row.current_company,
      noticePeriod: row.notice_period || '',
      gender: row.gender || '',
      maritalStatus: row.marital_status || '',
      resumeUrl: row.resume_path || null,
      resume_path: row.resume_path,
      resume_link: row.resume_path,
      resumeScore: row.resume_score || 0,
      skills: Array.isArray(row.extracted_skills) ? row.extracted_skills : (row.extracted_skills ? row.extracted_skills : []),
      matchedSkills: Array.isArray(row.matched_skills) ? row.matched_skills : (row.matched_skills ? row.matched_skills : []),
      missingSkills: Array.isArray(row.missing_skills) ? row.missing_skills : (row.missing_skills ? row.missing_skills : []),
      aiSummary: row.ai_summary || null,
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
      currentSalary: row.current_salary || null,
      expectedSalary: row.expected_salary || null,
      linkedinUrl: row.linkedin_url || null,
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

    // AI verification call to confirm the application details (non-blocking)
    notifyCallingAgent(userId, jobId, 'applied');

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







