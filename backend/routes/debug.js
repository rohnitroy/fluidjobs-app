const express = require('express');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

/**
 * Get resume analysis logs for debugging
 * GET /api/debug/resume-analysis?limit=50
 * GET /api/debug/resume-analysis/:applicationId
 */
router.get('/resume-analysis/:applicationId?', authenticateToken, async (req, res) => {
  try {
    const { applicationId } = req.params;
    const limit = parseInt(req.query.limit) || 50;

    let query, params;

    if (applicationId) {
      // Get logs for specific application
      query = `
        SELECT 
          ral.*,
          c.full_name as candidate_name,
          c.email as candidate_email,
          j.title as job_title,
          ja.resume_path
        FROM resume_analysis_logs ral
        LEFT JOIN candidates c ON c.candidate_id = ral.candidate_id
        LEFT JOIN jobs_enhanced j ON j.id = ral.job_id
        LEFT JOIN job_applications ja ON ja.application_id = ral.application_id
        WHERE ral.application_id = $1
        ORDER BY ral.created_at DESC
      `;
      params = [parseInt(applicationId)];
    } else {
      // Get recent logs
      query = `
        SELECT 
          ral.*,
          c.full_name as candidate_name,
          c.email as candidate_email,
          j.title as job_title,
          ja.resume_path
        FROM resume_analysis_logs ral
        LEFT JOIN candidates c ON c.candidate_id = ral.candidate_id
        LEFT JOIN jobs_enhanced j ON j.id = ral.job_id
        LEFT JOIN job_applications ja ON ja.application_id = ral.application_id
        ORDER BY ral.created_at DESC
        LIMIT $1
      `;
      params = [limit];
    }

    const result = await pool.query(query, params);

    // Get summary stats
    const statsResult = await pool.query(`
      SELECT 
        COUNT(*) as total_attempts,
        COUNT(*) FILTER (WHERE status = 'completed') as successful,
        COUNT(*) FILTER (WHERE status = 'error') as failed,
        COUNT(*) FILTER (WHERE status LIKE '%vision%') as vision_attempts,
        COUNT(*) FILTER (WHERE status = 'vision_success') as vision_success,
        COUNT(*) FILTER (WHERE extraction_method = 'pdf_parse') as pdf_parse_used,
        AVG(duration_ms) FILTER (WHERE status = 'completed') as avg_duration_ms,
        MAX(created_at) as last_attempt
      FROM resume_analysis_logs
      WHERE created_at > NOW() - INTERVAL '7 days'
    `);

    res.json({
      success: true,
      logs: result.rows,
      stats: statsResult.rows[0],
      environment: {
        sarvam_enabled: process.env.SARVAM_VISION_ENABLED === 'true',
        has_api_key: !!process.env.SARVAM_API_KEY,
        api_key_preview: process.env.SARVAM_API_KEY ? 
          process.env.SARVAM_API_KEY.substring(0, 10) + '...' : 'NOT SET'
      }
    });
  } catch (error) {
    console.error('[debug/resume-analysis] Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Get system health check
 * GET /api/debug/health
 */
router.get('/health', async (req, res) => {
  try {
    // Check database
    const dbCheck = await pool.query('SELECT NOW()');
    
    // Check if resume_analysis_logs table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'resume_analysis_logs'
      )
    `);

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      database: {
        connected: true,
        time: dbCheck.rows[0].now
      },
      logging_table: {
        exists: tableCheck.rows[0].exists
      },
      environment: {
        node_env: process.env.NODE_ENV,
        sarvam_vision_enabled: process.env.SARVAM_VISION_ENABLED,
        has_sarvam_api_key: !!process.env.SARVAM_API_KEY,
        has_cloudinary_config: !!(
          process.env.CLOUDINARY_CLOUD_NAME &&
          process.env.CLOUDINARY_API_KEY &&
          process.env.CLOUDINARY_API_SECRET
        )
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * Manually trigger resume analysis for an application
 * POST /api/debug/reanalyze/:applicationId
 */
router.post('/reanalyze/:applicationId', authenticateToken, async (req, res) => {
  try {
    const { applicationId } = req.params;

    // Get application details
    const appResult = await pool.query(
      `SELECT ja.*, c.candidate_id, ja.resume_path
       FROM job_applications ja
       JOIN candidates c ON c.candidate_id = ja.candidate_id
       WHERE ja.application_id = $1`,
      [parseInt(applicationId)]
    );

    if (appResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Application not found' });
    }

    const app = appResult.rows[0];

    if (!app.resume_path) {
      return res.status(400).json({ success: false, error: 'No resume found for this application' });
    }

    // Download resume from Cloudinary
    const axios = require('axios');
    const resumeResponse = await axios.get(app.resume_path, { responseType: 'arraybuffer' });
    const fileBuffer = Buffer.from(resumeResponse.data);

    // Trigger analysis
    const { parseAndAnalyzeResume } = require('../services/sarvamVisionService');
    const pdfParse = require('pdf-parse');

    const jobResult = await pool.query(
      `SELECT title, description, skills FROM jobs_enhanced WHERE id = $1`,
      [app.job_id]
    );
    const job = jobResult.rows[0] || {};

    const result = await parseAndAnalyzeResume(
      fileBuffer,
      job.title || '',
      job.description || '',
      async (buf) => {
        const pdfData = await pdfParse(buf);
        return pdfData.text || '';
      }
    );

    if (result) {
      // Update application
      await pool.query(
        `UPDATE job_applications
         SET resume_score = $1,
             extracted_skills = $2,
             matched_skills = $3,
             missing_skills = $4,
             ai_summary = $5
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

      res.json({
        success: true,
        message: 'Resume re-analyzed successfully',
        result: {
          score: result.score,
          skills: result.skills,
          matched_skills: result.matched_skills,
          missing_skills: result.missing_skills,
          summary: result.summary
        }
      });
    } else {
      res.status(500).json({
        success: false,
        error: 'Analysis failed - check logs for details'
      });
    }
  } catch (error) {
    console.error('[debug/reanalyze] Error:', error);
    res.status(500).json({ success: false, error: error.message, stack: error.stack });
  }
});

/**
 * Run pending migrations
 * POST /api/debug/run-migrations
 */
router.post('/run-migrations', authenticateToken, async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    
    // Check if migration 040 exists
    const migrationPath = path.join(__dirname, '../../database/migrations/040_create_resume_analysis_logs.sql');
    
    if (!fs.existsSync(migrationPath)) {
      return res.status(404).json({
        success: false,
        error: 'Migration file not found'
      });
    }

    // Read and execute migration
    const sql = fs.readFileSync(migrationPath, 'utf8');
    await pool.query(sql);

    res.json({
      success: true,
      message: 'Migration 040_create_resume_analysis_logs executed successfully'
    });
  } catch (error) {
    console.error('[debug/run-migrations] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      hint: 'Table may already exist or SQL syntax error'
    });
  }
});

module.exports = router;
