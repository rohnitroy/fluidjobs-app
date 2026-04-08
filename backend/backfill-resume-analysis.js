/**
 * Backfill resume analysis for existing applications.
 * Finds all job_applications that have a resume_path but no resume_score,
 * downloads the PDF from MinIO, runs Sarvam analysis, and saves results.
 *
 * Usage: node backfill-resume-analysis.js
 * Optional: node backfill-resume-analysis.js --limit=20  (process only N records)
 */
require('dotenv').config();
const pool = require('./config/database');
const axios = require('axios');
const pdfParse = require('pdf-parse');
const { parseAndAnalyzeResume } = require('./services/sarvamVisionService');

const LIMIT = (() => {
  const arg = process.argv.find(a => a.startsWith('--limit='));
  return arg ? parseInt(arg.split('=')[1]) : 9999;
})();

const CONCURRENCY = 3; // process N applications in parallel to avoid rate limits
const DELAY_MS = 1500; // delay between batches (ms) to respect Sarvam rate limits

async function downloadPdf(url) {
  // Skip local paths — only process MinIO/cloud URLs
  if (!url.startsWith('http')) {
    throw new Error(`Local path skipped (not in MinIO): ${url}`);
  }
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 20000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  return Buffer.from(response.data);
}

async function processApplication(app) {
  const { application_id, resume_path, job_id, job_title, job_description } = app;
  console.log(`\n[${application_id}] Processing: ${resume_path?.slice(-40)}`);

  try {
    // Download PDF
    const url = resume_path.startsWith('http')
      ? resume_path
      : `${process.env.BACKEND_URL || 'https://api.fluidjobs.ai'}${resume_path}`;

    const pdfBuffer = await downloadPdf(url);

    // Run analysis (Vision if enabled, falls back to pdf-parse)
    const result = await parseAndAnalyzeResume(
      pdfBuffer,
      job_title || '',
      job_description || '',
      async (buf) => {
        const data = await pdfParse(buf);
        return data.text || '';
      }
    );

    if (!result) {
      console.log(`  ⚠️  No result returned — skipping`);
      return { status: 'skipped' };
    }

    await pool.query(
      `UPDATE job_applications
       SET resume_score     = $1,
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
        application_id
      ]
    );

    console.log(`  ✅ score=${result.score}, skills=${(result.skills || []).length}, matched=${(result.matched_skills || []).length}`);
    return { status: 'ok', score: result.score };
  } catch (err) {
    console.error(`  ❌ Failed: ${err.message}`);
    return { status: 'error', error: err.message };
  }
}

async function main() {
  console.log('🔍 Fetching applications with resumes but no AI score...');

  const { rows } = await pool.query(`
    SELECT
      ja.application_id,
      ja.resume_path,
      ja.job_id,
      j.title   AS job_title,
      j.description AS job_description
    FROM job_applications ja
    LEFT JOIN jobs_enhanced j ON j.id = ja.job_id
    WHERE ja.resume_path IS NOT NULL
      AND ja.resume_path != ''
      AND ja.resume_path LIKE 'http%'
      AND (ja.resume_score IS NULL OR ja.resume_score = 0)
    ORDER BY ja.applied_at DESC
    LIMIT $1
  `, [LIMIT]);

  console.log(`Found ${rows.length} applications to process (limit: ${LIMIT})\n`);

  if (rows.length === 0) {
    console.log('Nothing to backfill.');
    await pool.end();
    return;
  }

  let ok = 0, skipped = 0, errors = 0;

  // Process in batches of CONCURRENCY
  for (let i = 0; i < rows.length; i += CONCURRENCY) {
    const batch = rows.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map(processApplication));
    results.forEach(r => {
      if (r.status === 'ok') ok++;
      else if (r.status === 'skipped') skipped++;
      else errors++;
    });

    // Rate limit delay between batches
    if (i + CONCURRENCY < rows.length) {
      await new Promise(r => setTimeout(r, DELAY_MS));
    }
  }

  console.log(`\n📊 Backfill complete: ${ok} scored, ${skipped} skipped, ${errors} errors`);
  await pool.end();
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
