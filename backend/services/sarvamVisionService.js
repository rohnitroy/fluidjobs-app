/**
 * Sarvam Document Intelligence Service
 * Uses the sarvamai SDK to parse resume PDFs and extract structured data.
 * Falls back gracefully if SARVAM_VISION_ENABLED is not set.
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ENABLED = process.env.SARVAM_VISION_ENABLED === 'true';
const API_KEY = process.env.SARVAM_API_KEY;
const SARVAM_API_URL = 'https://api.sarvam.ai/v1/chat/completions';

// Validate API key on module load
if (ENABLED && !API_KEY) {
  console.error('❌ [SarvamVision] CRITICAL: SARVAM_VISION_ENABLED=true but SARVAM_API_KEY is not set!');
  console.error('❌ [SarvamVision] Resume analysis will be skipped. Please set SARVAM_API_KEY in environment variables.');
} else if (ENABLED && API_KEY) {
  console.log('✅ [SarvamVision] Initialized with API key:', API_KEY.substring(0, 10) + '...');
} else {
  console.log('ℹ️  [SarvamVision] Vision API disabled (SARVAM_VISION_ENABLED != true)');
}

/**
 * Parse a resume PDF buffer using Sarvam Document Intelligence.
 * Returns extracted HTML text from the document.
 * @param {Buffer} pdfBuffer
 * @returns {Promise<string>} extracted text/HTML
 */
async function extractResumeText(pdfBuffer) {
  if (!ENABLED || !API_KEY) {
    return null; // Caller falls back to pdf-parse
  }

  // Lazy-require heavy packages only when Vision is actually used
  const { SarvamAIClient } = require('sarvamai');
  const AdmZip = require('adm-zip');

  // Write buffer to a temp file (SDK requires a file path)
  const tmpPath = path.join(os.tmpdir(), `resume_${Date.now()}.pdf`);
  const outZip = path.join(os.tmpdir(), `resume_out_${Date.now()}.zip`);

  try {
    fs.writeFileSync(tmpPath, pdfBuffer);

    const client = new SarvamAIClient({ apiSubscriptionKey: API_KEY });

    const job = await client.documentIntelligence.createJob({
      language: 'en-IN',
      outputFormat: 'html'
    });

    await job.uploadFile(tmpPath);
    await job.start();

    const status = await job.waitUntilComplete();
    if (status.job_state !== 'COMPLETED') {
      console.warn(`[SarvamVision] Job ended with state: ${status.job_state}`);
      return null;
    }

    await job.downloadOutput(outZip);

    // Extract HTML from the ZIP
    const zip = new AdmZip(outZip);
    const entries = zip.getEntries();
    let htmlContent = '';
    for (const entry of entries) {
      if (entry.entryName.endsWith('.html') || entry.entryName.endsWith('.htm')) {
        htmlContent += entry.getData().toString('utf8');
      }
    }

    // Convert HTML to plain text by removing tags
    if (htmlContent) {
      // Remove HTML tags and decode entities
      const plainText = htmlContent
        .replace(/<[^>]*>/g, ' ')  // Remove HTML tags
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')  // Collapse multiple spaces
        .trim();
      
      // Return plain text only if it has meaningful content
      if (plainText && plainText.length > 100) {
        console.log('[SarvamVision] Extracted plain text from HTML, length:', plainText.length);
        return plainText;
      }
    }

    console.warn('[SarvamVision] HTML content was empty or too short');
    return null;
  } catch (err) {
    console.warn('[SarvamVision] Document Intelligence failed:', err.message);
    return null;
  } finally {
    // Clean up temp files
    try { fs.unlinkSync(tmpPath); } catch (_) {}
    try { fs.unlinkSync(outZip); } catch (_) {}
  }
}

/**
 * Analyze extracted resume text against a job description using Sarvam 105B.
 * Returns structured JSON: { skills, score, matched_skills, missing_skills, summary }
 * @param {string} resumeText
 * @param {string} jobTitle
 * @param {string} jobDescription
 */
async function analyzeResumeWithLLM(resumeText, jobTitle = '', jobDescription = '') {
  if (!API_KEY) return null;

  const prompt = `You are an expert technical recruiter. Analyze the following resume and job description.

RESUME:
${resumeText.slice(0, 5000)}

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jobDescription.slice(0, 2000)}

Return ONLY a valid JSON object (no markdown, no explanation) in this exact format:
{"skills":["skill1","skill2"],"score":75,"matched_skills":["skill1"],"missing_skills":["skill2"],"summary":"One sentence summary"}

Rules:
- "skills": up to 15 key technical and professional skills extracted from the resume
- "score": 0-100 match score of resume vs job description (base on resume quality if no JD)
- "matched_skills": skills from resume that match the JD requirements
- "missing_skills": key JD requirements not found in resume
- "summary": brief one-sentence assessment`;

  const response = await axios.post(
    SARVAM_API_URL,
    {
      model: 'sarvam-105b',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2000
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      timeout: 30000
    }
  );

  let raw = response.data?.choices?.[0]?.message?.content 
    || response.data?.choices?.[0]?.message?.reasoning_content 
    || '';
  
  // Extract JSON from the response (it might be embedded in reasoning text)
  const jsonMatch = raw.match(/\{[\s\S]*?"summary"\s*:\s*"[^"]*"\s*\}/);
  if (jsonMatch) {
    raw = jsonMatch[0];
  }
  
  raw = raw.replace(/```json/g, '').replace(/```/g, '').trim();

  try {
    return JSON.parse(raw);
  } catch {
    // Try to extract JSON from the response if it's wrapped in text
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch (_) {}
    }
    const scoreMatch = raw.match(/"score"\s*:\s*(\d+)/);
    const skillsMatch = raw.match(/"skills"\s*:\s*\[([^\]]*)\]/);
    const skills = skillsMatch ? skillsMatch[1].split(',').map(s => s.trim().replace(/"/g, '')).filter(Boolean) : [];
    console.warn('[SarvamVision] JSON parse failed, raw response:', raw.slice(0, 200));
    return {
      skills,
      score: scoreMatch ? parseInt(scoreMatch[1]) : 0,
      matched_skills: [],
      missing_skills: [],
      summary: 'Analysis completed'
    };
  }
}

/**
 * Full pipeline: PDF buffer → Vision extraction → 105B analysis → structured result
 * Falls back to plain pdf-parse if Vision is disabled or fails.
 * @param {Buffer} pdfBuffer
 * @param {string} jobTitle
 * @param {string} jobDescription
 * @param {Function} fallbackTextExtractor - async fn(buffer) => string (pdf-parse)
 * @param {number} logId - Optional log ID for database tracking
 */
async function parseAndAnalyzeResume(pdfBuffer, jobTitle, jobDescription, fallbackTextExtractor, logId = null) {
  const pool = require('../config/database');
  
  console.log('[parseAndAnalyzeResume] 🔍 Starting resume analysis');
  console.log('[parseAndAnalyzeResume] PDF buffer size:', pdfBuffer?.length || 0, 'bytes');
  console.log('[parseAndAnalyzeResume] Job:', jobTitle);
  console.log('[parseAndAnalyzeResume] Vision enabled:', ENABLED);
  console.log('[parseAndAnalyzeResume] Has API key:', !!API_KEY);
  
  let resumeText = null;
  let extractionMethod = 'none';

  // Try Vision API first
  if (ENABLED && API_KEY) {
    console.log('[parseAndAnalyzeResume] 📄 Attempting Vision API extraction...');
    if (logId) {
      await pool.query(
        `UPDATE resume_analysis_logs SET step = 'vision_api_extraction' WHERE id = $1`,
        [logId]
      ).catch(() => {});
    }
    
    try {
      resumeText = await extractResumeText(pdfBuffer);
      if (resumeText) {
        console.log('[parseAndAnalyzeResume] ✅ Vision API extraction successful, text length:', resumeText.length);
        extractionMethod = 'vision_api';
        if (logId) {
          await pool.query(
            `UPDATE resume_analysis_logs 
             SET status = 'vision_success', extraction_method = 'vision_api', text_extracted_length = $1 
             WHERE id = $2`,
            [resumeText.length, logId]
          ).catch(() => {});
        }
      } else {
        console.warn('[parseAndAnalyzeResume] ⚠️ Vision API returned null/empty text');
        if (logId) {
          await pool.query(
            `UPDATE resume_analysis_logs SET status = 'vision_failed', error_message = 'Vision API returned empty text' WHERE id = $1`,
            [logId]
          ).catch(() => {});
        }
      }
    } catch (visionErr) {
      console.error('[parseAndAnalyzeResume] ❌ Vision API extraction failed:', visionErr.message);
      console.error('[parseAndAnalyzeResume] Vision error stack:', visionErr.stack);
      if (logId) {
        await pool.query(
          `UPDATE resume_analysis_logs 
           SET status = 'vision_failed', error_message = $1, error_stack = $2 
           WHERE id = $3`,
          [visionErr.message, visionErr.stack, logId]
        ).catch(() => {});
      }
    }
  } else {
    console.log('[parseAndAnalyzeResume] ⏭️ Skipping Vision API (disabled or no API key)');
  }

  // Fall back to pdf-parse
  if (!resumeText && fallbackTextExtractor) {
    console.log('[parseAndAnalyzeResume] 📝 Falling back to pdf-parse...');
    if (logId) {
      await pool.query(
        `UPDATE resume_analysis_logs SET step = 'pdf_parse_extraction' WHERE id = $1`,
        [logId]
      ).catch(() => {});
    }
    
    try {
      resumeText = await fallbackTextExtractor(pdfBuffer);
      console.log('[parseAndAnalyzeResume] ✅ pdf-parse extraction successful, text length:', resumeText?.length || 0);
      extractionMethod = 'pdf_parse';
      if (logId) {
        await pool.query(
          `UPDATE resume_analysis_logs 
           SET extraction_method = 'pdf_parse', text_extracted_length = $1 
           WHERE id = $2`,
          [resumeText?.length || 0, logId]
        ).catch(() => {});
      }
    } catch (e) {
      console.error('[parseAndAnalyzeResume] ❌ pdf-parse extraction failed:', e.message);
      console.error('[parseAndAnalyzeResume] pdf-parse error stack:', e.stack);
      if (logId) {
        await pool.query(
          `UPDATE resume_analysis_logs 
           SET error_message = $1, error_stack = $2 
           WHERE id = $3`,
          [`pdf-parse failed: ${e.message}`, e.stack, logId]
        ).catch(() => {});
      }
    }
  }

  if (!resumeText) {
    console.error('[parseAndAnalyzeResume] ❌ CRITICAL: No text extracted from resume (both Vision and pdf-parse failed)');
    return null;
  }

  console.log('[parseAndAnalyzeResume] 🤖 Analyzing resume with LLM...');
  if (logId) {
    await pool.query(
      `UPDATE resume_analysis_logs SET step = 'llm_analysis' WHERE id = $1`,
      [logId]
    ).catch(() => {});
  }
  
  try {
    const result = await analyzeResumeWithLLM(resumeText, jobTitle, jobDescription);
    console.log('[parseAndAnalyzeResume] ✅ LLM analysis complete:', {
      score: result?.score,
      skillsCount: result?.skills?.length || 0,
      matchedCount: result?.matched_skills?.length || 0,
      missingCount: result?.missing_skills?.length || 0
    });
    return result;
  } catch (llmErr) {
    console.error('[parseAndAnalyzeResume] ❌ LLM analysis failed:', llmErr.message);
    console.error('[parseAndAnalyzeResume] LLM error stack:', llmErr.stack);
    if (logId) {
      await pool.query(
        `UPDATE resume_analysis_logs 
         SET status = 'llm_failed', error_message = $1, error_stack = $2 
         WHERE id = $3`,
        [llmErr.message, llmErr.stack, logId]
      ).catch(() => {});
    }
    return null;
  }
}

module.exports = { parseAndAnalyzeResume, extractResumeText, analyzeResumeWithLLM };
