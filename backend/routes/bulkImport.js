const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const XLSX = require('xlsx');
const { Readable } = require('stream');
const crypto = require('crypto');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { logAudit } = require('../middleware/auditLogger');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ── Field mapping: normalize common header variations to DB column names ──────
const FIELD_MAP = {
  // Name
  full_name: 'full_name', name: 'full_name', 'full name': 'full_name', candidate_name: 'full_name',
  first_name: 'first_name', 'first name': 'first_name',
  last_name: 'last_name', 'last name': 'last_name',
  // Contact
  email: 'email', email_address: 'email', 'email address': 'email',
  phone: 'phone_number', phone_number: 'phone_number', mobile: 'phone_number', 'phone number': 'phone_number', contact: 'phone_number',
  // Employment
  current_company: 'current_company', company: 'current_company', employer: 'current_company', 'current company': 'current_company',
  previous_company: 'previous_company', 'previous company': 'previous_company', last_company: 'previous_company',
  currently_employed: 'currently_employed', 'currently employed': 'currently_employed', employment_status: 'currently_employed',
  notice_period: 'notice_period', 'notice period': 'notice_period', notice: 'notice_period',
  // CTC
  current_ctc: 'current_ctc', current_salary: 'current_ctc', 'current ctc': 'current_ctc', 'current salary': 'current_ctc',
  expected_ctc: 'expected_ctc', expected_salary: 'expected_ctc', 'expected ctc': 'expected_ctc', 'expected salary': 'expected_ctc',
  // Experience
  experience_years: 'experience_years', experience: 'experience_years', years_of_experience: 'experience_years', 'experience years': 'experience_years',
  // Location
  location: 'location', city: 'location', current_city: 'location', 'current city': 'location',
  // Personal
  gender: 'gender',
  marital_status: 'marital_status', 'marital status': 'marital_status',
  // Job
  job_title: 'job_title', 'job title': 'job_title', designation: 'job_title', role: 'job_title',
  // Other
  linkedin_url: 'linkedin_url', linkedin: 'linkedin_url',
  resume_link: 'resume_link', resume_url: 'resume_link', resume: 'resume_link',
  skills: 'skills',
  last_working_day: 'last_working_day', 'last working day': 'last_working_day',
};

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
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const ext = req.file.originalname.split('.').pop().toLowerCase();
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

    if (!row.full_name || !row.email) {
      results.errors.push(`Row ${i + 2}: Missing required fields (full_name, email)`);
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
        importedIds.push(existing.rows[0].candidate_id); // still track for "add to job"
        continue;
      }

      const candidateId = `FLC${Date.now()}${Math.floor(Math.random() * 100)}`;

      const inserted = await pool.query(`
        INSERT INTO public.candidates (
          candidate_id, full_name, email, phone_number, gender, marital_status,
          current_company, previous_company, notice_period, current_ctc, expected_ctc,
          location, city, currently_employed, experience_years, job_title,
          linkedin_url, resume_link, skills, last_working_day, source,
          created_at, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$13,$14,$15,$16,$17,$18,$19,
          'Bulk Import', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        ) RETURNING candidate_id
      `, [
        candidateId,
        row.full_name,
        row.email.toLowerCase(),
        row.phone_number || null,
        row.gender || null,
        row.marital_status || null,
        row.current_company || null,
        row.previous_company || null,
        row.notice_period || null,
        row.current_ctc ? parseFloat(String(row.current_ctc).replace(/[^0-9.]/g, '')) || null : null,
        row.expected_ctc ? parseFloat(String(row.expected_ctc).replace(/[^0-9.]/g, '')) || null : null,
        row.location || null,
        row.currently_employed || null,
        row.experience_years ? parseFloat(row.experience_years) || null : null,
        row.job_title || null,
        row.linkedin_url || null,
        row.resume_link || null,
        row.skills || null,
        row.last_working_day || null,
      ]);

      importedIds.push(inserted.rows[0].candidate_id);
      results.processed++;
    } catch (err) {
      results.errors.push(`Row ${i + 2}: ${err.message}`);
    }
  }

  await logAudit(
    req.user.id, req.user.name || req.user.email,
    'BULK_IMPORT',
    `Imported ${results.processed} candidates (${results.duplicates} duplicates, ${results.errors.length} errors)`,
    'bulk_import', null, req
  );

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
// Add selected candidates to a published job (creates job_applications + pipeline stage)
router.post('/add-to-job', authenticateToken, async (req, res) => {
  const { candidateIds, jobId } = req.body;

  if (!candidateIds || !Array.isArray(candidateIds) || candidateIds.length === 0) {
    return res.status(400).json({ error: 'candidateIds array is required' });
  }
  if (!jobId) {
    return res.status(400).json({ error: 'jobId is required' });
  }

  // Verify job exists and is published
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
      // Check for duplicate application
      const dupCheck = await pool.query(
        `SELECT application_id FROM job_applications WHERE job_id = $1 AND candidate_id = $2`,
        [parseInt(jobId), candidateId]
      );

      if (dupCheck.rows.length > 0) {
        results.alreadyApplied++;
        continue;
      }

      // Create job application
      let appResult;
      try {
        appResult = await pool.query(
          `INSERT INTO job_applications (job_id, candidate_id, user_id, status, applied_at)
           VALUES ($1, $2, NULL, 'submitted', CURRENT_TIMESTAMP)
           RETURNING application_id`,
          [parseInt(jobId), candidateId]
        );
      } catch (insertErr) {
        // Fallback if user_id has NOT NULL constraint
        appResult = await pool.query(
          `INSERT INTO job_applications (job_id, candidate_id, user_id, status, applied_at)
           VALUES ($1, $2, '', 'submitted', CURRENT_TIMESTAMP)
           RETURNING application_id`,
          [parseInt(jobId), candidateId]
        );
      }

      // Create pipeline stage entry at "Applied"
      const initHistory = JSON.stringify([{
        fromStage: 'Applied',
        toStage: 'Applied',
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

  await logAudit(
    req.user.id, req.user.name || req.user.email,
    'BULK_ADD_TO_JOB',
    `Added ${results.added} candidates to job "${job.title}" (ID: ${jobId})`,
    'job', jobId, req
  );

  res.json({
    success: true,
    jobTitle: job.title,
    added: results.added,
    alreadyApplied: results.alreadyApplied,
    errors: results.errors,
  });
});

module.exports = router;
