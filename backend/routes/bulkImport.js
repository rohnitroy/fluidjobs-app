const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const XLSX = require('xlsx');
const { Readable } = require('stream');
const pool = require('../config/database');
const { isRestricted } = require('../utils/candidateRestriction');
const { isEmail } = require('../utils/isEmail');
const { authenticateToken } = require('../middleware/auth');
const { logAudit } = require('../middleware/auditLogger');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ── Ensure required columns exist (safe to run every time) ───────────────────
async function ensureColumns() {
  const alters = [
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'Database'`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS joining_date VARCHAR(100)`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS mode_of_job VARCHAR(50)`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS job_title VARCHAR(255)`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS last_working_day VARCHAR(255)`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS linkedin_url TEXT`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS skills TEXT`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS previous_company VARCHAR(255)`,
    `ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS currently_employed VARCHAR(10)`,
  ];
  for (const sql of alters) {
    try { await pool.query(sql); } catch (e) { /* ignore — column already exists */ }
  }
  // Backfill: candidates with no job applications are bulk-imported (or manually added)
  // Mark them as 'Bulk Import' so the source filter works correctly
  try {
    await pool.query(`
      UPDATE public.candidates
      SET source = 'Bulk Import'
      WHERE (source IS NULL OR source = 'Database')
        AND candidate_id NOT IN (SELECT DISTINCT candidate_id FROM job_applications WHERE candidate_id IS NOT NULL)
    `);
  } catch (e) { /* non-fatal */ }
}

// ── Comprehensive field mapping ───────────────────────────────────────────────
// Maps any reasonable header variation → DB column name
const FIELD_MAP = {
  // Full name
  full_name: 'full_name', name: 'full_name', 'full name': 'full_name',
  candidate_name: 'full_name', 'candidate name': 'full_name',
  'name of candidate': 'full_name',
  // First / Last name (combined later)
  first_name: 'first_name', 'first name': 'first_name', firstname: 'first_name',
  last_name: 'last_name', 'last name': 'last_name', lastname: 'last_name', surname: 'last_name',
  // Email
  email: 'email', email_address: 'email', 'email address': 'email', 'email id': 'email',
  'e-mail': 'email', 'e mail': 'email',
  // Phone
  phone: 'phone_number', phone_number: 'phone_number', mobile: 'phone_number',
  'phone number': 'phone_number', 'mobile number': 'phone_number', contact: 'phone_number',
  'contact number': 'phone_number', 'phone no': 'phone_number', 'mobile no': 'phone_number',
  // Gender
  gender: 'gender', sex: 'gender',
  // Marital status
  marital_status: 'marital_status', 'marital status': 'marital_status', marital: 'marital_status',
  // Current company
  current_company: 'current_company', company: 'current_company', employer: 'current_company',
  'current company': 'current_company', 'current employer': 'current_company',
  'present company': 'current_company', organisation: 'current_company', organization: 'current_company',
  // Previous / last company
  previous_company: 'previous_company', 'previous company': 'previous_company',
  last_company: 'previous_company', 'last company': 'previous_company',
  'last employer': 'previous_company', 'previous employer': 'previous_company',
  // Currently employed / working status
  currently_employed: 'currently_employed', 'currently employed': 'currently_employed',
  employment_status: 'currently_employed', 'employment status': 'currently_employed',
  'working?': 'currently_employed', working: 'currently_employed',
  'currently working': 'currently_employed', 'is employed': 'currently_employed',
  // Notice period
  notice_period: 'notice_period', 'notice period': 'notice_period', notice: 'notice_period',
  'notice (days)': 'notice_period', 'notice period (days)': 'notice_period',
  // Current CTC / salary
  current_ctc: 'current_ctc', 'current ctc': 'current_ctc',
  current_salary: 'current_ctc', 'current salary': 'current_ctc',
  'ctc (current)': 'current_ctc', 'current ctc (lpa)': 'current_ctc',
  'curr ctc': 'current_ctc', 'curr. ctc': 'current_ctc',
  // Expected CTC / salary
  expected_ctc: 'expected_ctc', 'expected ctc': 'expected_ctc',
  expected_salary: 'expected_ctc', 'expected salary': 'expected_ctc',
  'ctc (expected)': 'expected_ctc', 'expected ctc (lpa)': 'expected_ctc',
  'exp ctc': 'expected_ctc', 'exp. ctc': 'expected_ctc',
  // Experience
  experience_years: 'experience_years', experience: 'experience_years',
  'experience years': 'experience_years', 'years of experience': 'experience_years',
  'total experience': 'experience_years', 'total exp': 'experience_years',
  'exp (years)': 'experience_years', 'experience (years)': 'experience_years',
  'total experience (years)': 'experience_years', 'yrs of exp': 'experience_years',
  'work experience': 'experience_years',
  // Location / city
  location: 'location', city: 'location', current_city: 'location',
  'current city': 'location', 'current location': 'location',
  'city/location': 'location', 'location/city': 'location',
  // Job title / designation
  job_title: 'job_title', 'job title': 'job_title', designation: 'job_title',
  role: 'job_title', 'current role': 'job_title', 'current designation': 'job_title',
  position: 'job_title', 'current position': 'job_title', title: 'job_title',
  // Last working day / joining date
  last_working_day: 'last_working_day', 'last working day': 'last_working_day',
  lwd: 'last_working_day', 'last date': 'last_working_day',
  joining_date: 'joining_date', 'joining date': 'joining_date',
  'date of joining': 'joining_date', 'earliest date of joining': 'joining_date',
  'available from': 'joining_date', 'earliest joining': 'joining_date',
  // Mode of job
  mode_of_job: 'mode_of_job', 'mode of job': 'mode_of_job',
  'work mode': 'mode_of_job', workmode: 'mode_of_job',
  'job mode': 'mode_of_job', 'work type': 'mode_of_job',
  // LinkedIn
  linkedin_url: 'linkedin_url', linkedin: 'linkedin_url',
  'linkedin url': 'linkedin_url', 'linkedin profile': 'linkedin_url',
  'linkedin link': 'linkedin_url',
  // Resume
  resume_link: 'resume_link', resume_url: 'resume_link', resume: 'resume_link',
  'resume link': 'resume_link', 'resume url': 'resume_link',
  'cv link': 'resume_link', 'cv url': 'resume_link',
  // Skills
  skills: 'skills', 'key skills': 'skills', 'skill set': 'skills',
  'technical skills': 'skills', 'core skills': 'skills',
};

// ── Validation Functions ─────────────────────────────────────────────────────
function validateEmail(email) {
  if (!email) return { valid: false, error: 'Email is required' };
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { valid: false, error: 'Invalid email format' };
  }
  if (email.length > 255) {
    return { valid: false, error: 'Email too long (max 255 characters)' };
  }
  return { valid: true };
}

function validatePhone(phone) {
  if (!phone) return { valid: true }; // Phone is optional
  const cleaned = phone.replace(/[\s\-\(\)]/g, '');
  if (cleaned.length < 10 || cleaned.length > 15) {
    return { valid: false, error: 'Phone number must be 10-15 digits' };
  }
  if (!/^\+?[0-9]+$/.test(cleaned)) {
    return { valid: false, error: 'Phone number contains invalid characters' };
  }
  return { valid: true };
}

function validateName(name) {
  if (!name) return { valid: false, error: 'Name is required' };
  if (name.length < 2) {
    return { valid: false, error: 'Name too short (min 2 characters)' };
  }
  if (name.length > 255) {
    return { valid: false, error: 'Name too long (max 255 characters)' };
  }
  return { valid: true };
}

function validateUrl(url, fieldName) {
  if (!url) return { valid: true }; // URLs are optional
  try {
    new URL(url);
    return { valid: true };
  } catch {
    return { valid: false, error: `Invalid ${fieldName} URL format` };
  }
}

function validateGender(gender) {
  if (!gender) return { valid: true }; // Optional
  const validGenders = ['male', 'female', 'other', 'm', 'f', 'o'];
  if (!validGenders.includes(gender.toLowerCase())) {
    return { valid: false, error: 'Gender must be Male, Female, or Other' };
  }
  return { valid: true };
}

function validateMaritalStatus(status) {
  if (!status) return { valid: true }; // Optional
  const validStatuses = ['single', 'married', 'divorced', 'widowed'];
  if (!validStatuses.includes(status.toLowerCase())) {
    return { valid: false, error: 'Marital status must be Single, Married, Divorced, or Widowed' };
  }
  return { valid: true };
}

function normalizeRow(rawRow) {
  const normalized = {};
  for (const [key, value] of Object.entries(rawRow)) {
    const cleanKey = key.trim().toLowerCase().replace(/\s+/g, ' ');
    const mappedKey = FIELD_MAP[cleanKey];
    if (mappedKey && value !== undefined && value !== null && String(value).trim() !== '') {
      normalized[mappedKey] = String(value).trim();
    }
  }
  // Combine first_name + last_name → full_name if full_name not present
  if (!normalized.full_name && (normalized.first_name || normalized.last_name)) {
    normalized.full_name = [normalized.first_name, normalized.last_name].filter(Boolean).join(' ');
  }
  return normalized;
}

function validateRow(row, rowNumber) {
  const errors = [];
  
  // Validate required fields
  const nameValidation = validateName(row.full_name);
  if (!nameValidation.valid) {
    errors.push(`Row ${rowNumber}: ${nameValidation.error}`);
  }
  
  const emailValidation = validateEmail(row.email);
  if (!emailValidation.valid) {
    errors.push(`Row ${rowNumber}: ${emailValidation.error}`);
  }
  
  // Validate optional fields
  if (row.phone_number) {
    const phoneValidation = validatePhone(row.phone_number);
    if (!phoneValidation.valid) {
      errors.push(`Row ${rowNumber}: ${phoneValidation.error}`);
    }
  }
  
  if (row.linkedin_url) {
    const linkedinValidation = validateUrl(row.linkedin_url, 'LinkedIn');
    if (!linkedinValidation.valid) {
      errors.push(`Row ${rowNumber}: ${linkedinValidation.error}`);
    }
  }
  
  if (row.resume_link) {
    const resumeValidation = validateUrl(row.resume_link, 'Resume');
    if (!resumeValidation.valid) {
      errors.push(`Row ${rowNumber}: ${resumeValidation.error}`);
    }
  }
  
  if (row.gender) {
    const genderValidation = validateGender(row.gender);
    if (!genderValidation.valid) {
      errors.push(`Row ${rowNumber}: ${genderValidation.error}`);
    }
  }
  
  if (row.marital_status) {
    const maritalValidation = validateMaritalStatus(row.marital_status);
    if (!maritalValidation.valid) {
      errors.push(`Row ${rowNumber}: ${maritalValidation.error}`);
    }
  }
  
  // Validate numeric fields
  if (row.current_ctc && safeFloat(row.current_ctc) === null) {
    errors.push(`Row ${rowNumber}: Invalid current CTC value`);
  }
  
  if (row.expected_ctc && safeFloat(row.expected_ctc) === null) {
    errors.push(`Row ${rowNumber}: Invalid expected CTC value`);
  }
  
  if (row.experience_years && safeFloat(row.experience_years) === null) {
    errors.push(`Row ${rowNumber}: Invalid experience years value`);
  }
  
  return errors;
}

function safeFloat(val) {
  if (!val) return null;
  const n = parseFloat(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? null : n;
}

function parseExcel(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

async function parseCsv(buffer) {
  return new Promise((resolve, reject) => {
    const results = [];
    Readable.from(buffer.toString())
      .pipe(csv())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', reject);
  });
}

// ── POST /api/bulk-import/candidates ─────────────────────────────────────────
router.post('/candidates', authenticateToken, upload.single('file'), async (req, res) => {
  // Ensure all required columns exist on live DB before any inserts
  await ensureColumns();

  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ext = (req.file.originalname.split('.').pop() || '').toLowerCase();
  const isExcel = ['xlsx', 'xls'].includes(ext);
  const isCsv = ext === 'csv';

  if (!isExcel && !isCsv) {
    return res.status(400).json({ error: 'Only CSV, XLSX, and XLS files are supported' });
  }

  let rawRows = [];
  try {
    rawRows = isExcel ? parseExcel(req.file.buffer) : await parseCsv(req.file.buffer);
  } catch (err) {
    return res.status(400).json({ error: 'Failed to parse file: ' + err.message });
  }

  if (rawRows.length === 0) {
    return res.status(400).json({ error: 'File is empty or has no data rows' });
  }

  const results = { processed: 0, duplicates: 0, errors: [] };
  const importedIds = [];

  for (let i = 0; i < rawRows.length; i++) {
    const row = normalizeRow(rawRows[i]);

    // Skip completely empty rows
    if (!row.full_name && !row.email) continue;

    if (!row.full_name || !row.email) {
      results.errors.push(`Row ${i + 2}: Missing required fields (full_name / email)`);
      continue;
    }
    if (!isEmail(row.email)) {
      results.errors.push(`Row ${i + 2}: "${row.email}" is not a valid email address`);
      continue;
    }

    try {
      // Check for duplicate email
      const existing = await pool.query(
        'SELECT candidate_id FROM public.candidates WHERE LOWER(email) = LOWER($1)',
        [row.email]
      );

      if (existing.rows.length > 0) {
        results.duplicates++;
        importedIds.push(existing.rows[0].candidate_id);
        continue;
      }

      const { generateBulkImportCandidateId } = require('../utils/candidateIdGenerator');
      const candidateId = generateBulkImportCandidateId(row.job_title || 'Bulk Import');

      // Build INSERT with only the columns we know exist — no positional param bugs
      const inserted = await pool.query(`
        INSERT INTO public.candidates (
          candidate_id,
          full_name,
          email,
          phone_number,
          gender,
          marital_status,
          current_company,
          previous_company,
          notice_period,
          current_ctc,
          expected_ctc,
          location,
          city,
          currently_employed,
          experience_years,
          job_title,
          linkedin_url,
          resume_link,
          skills,
          last_working_day,
          joining_date,
          mode_of_job,
          source,
          created_at,
          updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,
          'Bulk Import', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING candidate_id
      `, [
        candidateId,                          // $1
        row.full_name,                        // $2
        row.email.toLowerCase(),              // $3
        row.phone_number || null,             // $4
        row.gender || null,                   // $5
        row.marital_status || null,           // $6
        row.current_company || null,          // $7
        row.previous_company || null,         // $8
        row.notice_period || null,            // $9
        safeFloat(row.current_ctc),           // $10
        safeFloat(row.expected_ctc),          // $11
        row.location || null,                 // $12  (location)
        row.location || null,                 // $13  (city — keep in sync)
        row.currently_employed || null,       // $14
        safeFloat(row.experience_years),      // $15
        row.job_title || null,                // $16
        row.linkedin_url || null,             // $17
        row.resume_link || null,              // $18
        row.skills || null,                   // $19
        row.last_working_day || null,         // $20
        row.joining_date || null,             // $21
        row.mode_of_job || null,              // $22
      ]);

      if (inserted.rows.length > 0) {
        importedIds.push(inserted.rows[0].candidate_id);
        results.processed++;
      }
    } catch (err) {
      console.error(`Bulk import row ${i + 2} error:`, err.message);
      results.errors.push(`Row ${i + 2}: ${err.message}`);
    }
  }

  try {
    await logAudit(
      req.user.id, req.user.name || req.user.email,
      'BULK_IMPORT',
      `Imported ${results.processed} candidates (${results.duplicates} duplicates, ${results.errors.length} errors)`,
      'bulk_import', null, req
    );
  } catch (e) { /* non-fatal */ }

  res.json({
    success: true,
    processed: results.processed,
    duplicates: results.duplicates,
    total: rawRows.length,
    errors: results.errors,
    importedIds,
  });
});

// ── POST /api/bulk-import/add-to-job ─────────────────────────────────────────
router.post('/add-to-job', authenticateToken, async (req, res) => {
  const { candidateIds, jobId } = req.body;

  if (!candidateIds || !Array.isArray(candidateIds) || candidateIds.length === 0) {
    return res.status(400).json({ error: 'candidateIds array is required' });
  }
  if (!jobId) {
    return res.status(400).json({ error: 'jobId is required' });
  }

  const jobCheck = await pool.query(
    `SELECT id, title, status FROM jobs_enhanced WHERE id = $1`,
    [parseInt(jobId)]
  );
  if (jobCheck.rows.length === 0) {
    return res.status(404).json({ error: 'Job not found' });
  }
  const job = jobCheck.rows[0];
  if (!['published', 'active'].includes((job.status || '').toLowerCase())) {
    return res.status(400).json({ error: 'Job is not published' });
  }

  const results = { added: 0, alreadyApplied: 0, errors: [] };

  for (const candidateId of candidateIds) {
    try {
      const dupCheck = await pool.query(
        `SELECT application_id FROM job_applications WHERE job_id = $1 AND candidate_id = $2`,
        [parseInt(jobId), candidateId]
      );
      if (dupCheck.rows.length > 0) { results.alreadyApplied++; continue; }
      if (await isRestricted(candidateId)) { results.errors.push(`Candidate ${candidateId} is restricted, or shares an email or phone number with someone who is`); continue; }

      try {
        await pool.query(
          `INSERT INTO job_applications (job_id, candidate_id, user_id, status, applied_at)
           VALUES ($1, $2, NULL, 'submitted', CURRENT_TIMESTAMP)`,
          [parseInt(jobId), candidateId]
        );
      } catch (insertErr) {
        await pool.query(
          `INSERT INTO job_applications (job_id, candidate_id, user_id, status, applied_at)
           VALUES ($1, $2, '', 'submitted', CURRENT_TIMESTAMP)`,
          [parseInt(jobId), candidateId]
        );
      }

      const initHistory = JSON.stringify([{
        fromStage: 'Applied', toStage: 'Applied',
        timestamp: new Date().toISOString(),
        changedBy: req.user.name || req.user.email || 'Admin',
        reason: 'Added via Bulk Import'
      }]);

      await pool.query(
        `INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at)
         VALUES ($1, $2, 'Applied', $3::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (job_id, candidate_id) DO NOTHING`,
        [parseInt(jobId), candidateId, initHistory]
      );

      results.added++;
    } catch (err) {
      results.errors.push(`Candidate ${candidateId}: ${err.message}`);
    }
  }

  try {
    await logAudit(
      req.user.id, req.user.name || req.user.email,
      'BULK_ADD_TO_JOB',
      `Added ${results.added} candidates to job "${job.title}" (ID: ${jobId})`,
      'job', jobId, req
    );
  } catch (e) { /* non-fatal */ }

  res.json({
    success: true,
    jobTitle: job.title,
    added: results.added,
    alreadyApplied: results.alreadyApplied,
    errors: results.errors,
  });
});

module.exports = router;
