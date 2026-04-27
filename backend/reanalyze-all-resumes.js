/**
 * Reanalyze All Existing Resumes
 * This script fetches all applications with resumes and triggers analysis
 */

const { Pool } = require('pg');
const axios = require('axios');
const { parseAndAnalyzeResume } = require('./services/sarvamVisionService');
const pdfParse = require('pdf-parse');

const pool = new Pool({
    host: '72.60.103.151',
    port: 5432,
    user: 'fluidadmin',
    password: 'admin123',
    database: 'fluiddb'
});

async function analyzeResumeFromUrl(applicationId, resumeUrl, jobId) {
    const startTime = Date.now();
    let logId = null;
    
    try {
        console.log(`\n📄 Analyzing application #${applicationId}...`);
        console.log(`   URL: ${resumeUrl.substring(0, 80)}...`);
        
        // Get candidate_id
        const appInfo = await pool.query(
            `SELECT candidate_id FROM job_applications WHERE application_id = $1`,
            [applicationId]
        );
        const candidateId = appInfo.rows[0]?.candidate_id;
        
        // Create log entry
        const logResult = await pool.query(
            `INSERT INTO resume_analysis_logs 
             (application_id, candidate_id, job_id, status, step, sarvam_enabled, has_api_key, started_at)
             VALUES ($1, $2, $3, 'started', 'downloading_pdf', $4, $5, NOW())
             RETURNING id`,
            [
                applicationId,
                candidateId,
                jobId,
                process.env.SARVAM_VISION_ENABLED === 'true',
                !!process.env.SARVAM_API_KEY
            ]
        );
        logId = logResult.rows[0].id;
        
        // Download PDF
        let fileBuffer;
        if (resumeUrl.startsWith('http')) {
            const response = await axios.get(resumeUrl, {
                responseType: 'arraybuffer',
                timeout: 30000
            });
            fileBuffer = Buffer.from(response.data);
        } else {
            // Local file
            const fs = require('fs');
            const path = require('path');
            const filePath = path.join(__dirname, resumeUrl);
            fileBuffer = fs.readFileSync(filePath);
        }
        
        await pool.query(
            `UPDATE resume_analysis_logs SET pdf_size = $1, step = 'parsing_resume' WHERE id = $2`,
            [fileBuffer.length, logId]
        );
        
        // Get job details
        const jobResult = await pool.query(
            `SELECT title, description, skills FROM jobs_enhanced WHERE id = $1`,
            [jobId]
        );
        const job = jobResult.rows[0] || {};
        
        // Analyze resume
        const result = await parseAndAnalyzeResume(
            fileBuffer,
            job.title || '',
            job.description || '',
            async (buf) => {
                const pdfData = await pdfParse(buf);
                return pdfData.text || '';
            },
            logId
        );
        
        if (!result) {
            throw new Error('No result returned from analysis');
        }
        
        // Save results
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
        
        // Update log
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
        
        console.log(`   ✅ Score: ${result.score}/100, Skills: ${(result.skills || []).length}, Time: ${Date.now() - startTime}ms`);
        return { success: true, score: result.score };
        
    } catch (error) {
        console.log(`   ❌ Failed: ${error.message}`);
        
        if (logId) {
            await pool.query(
                `UPDATE resume_analysis_logs 
                 SET status = 'error',
                     error_message = $1,
                     error_stack = $2,
                     completed_at = NOW(),
                     duration_ms = $3
                 WHERE id = $4`,
                [error.message, error.stack, Date.now() - startTime, logId]
            ).catch(e => console.error('Failed to log error:', e.message));
        }
        
        return { success: false, error: error.message };
    }
}

async function reanalyzeAll() {
    console.log('🔄 Reanalyzing All Resumes\n');
    console.log('='.repeat(60));
    
    try {
        // Get all applications with resumes but no scores
        const result = await pool.query(`
            SELECT 
                application_id,
                job_id,
                candidate_id,
                resume_path,
                applied_at
            FROM job_applications
            WHERE resume_path IS NOT NULL 
              AND resume_path != ''
              AND (resume_score IS NULL OR resume_score = 0)
            ORDER BY applied_at DESC
        `);
        
        console.log(`\nFound ${result.rows.length} resumes to analyze\n`);
        
        if (result.rows.length === 0) {
            console.log('✅ All resumes are already analyzed!');
            return;
        }
        
        let successCount = 0;
        let failCount = 0;
        
        for (const row of result.rows) {
            const result = await analyzeResumeFromUrl(
                row.application_id,
                row.resume_path,
                row.job_id
            );
            
            if (result.success) {
                successCount++;
            } else {
                failCount++;
            }
            
            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        console.log('\n' + '='.repeat(60));
        console.log('📊 RESULTS\n');
        console.log(`   ✅ Successfully analyzed: ${successCount}`);
        console.log(`   ❌ Failed: ${failCount}`);
        console.log(`   📈 Total: ${successCount + failCount}`);
        
    } catch (error) {
        console.error('\n❌ Reanalysis failed:', error.message);
        console.error(error);
    } finally {
        await pool.end();
    }
}

reanalyzeAll();
