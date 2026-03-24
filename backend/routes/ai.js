const express = require('express');
const router = express.Router();
const axios = require('axios');
const pool = require('../config/database');

// Configure your Sarvam API key here or via env variable
const SARVAM_API_KEY = process.env.SARVAM_API_KEY;
const SARVAM_API_URL = 'https://api.sarvam.ai/v1/chat/completions';

// 1. Generate Job Description
router.post('/generate-jd', async (req, res) => {
    try {
        const {
            job_title,
            job_domain,
            min_experience,
            max_experience,
            job_type,
            location,
            skills,
            min_salary,
            max_salary,
            show_salary_to_candidate
        } = req.body;

        const isInternship = job_type === 'Internship' || job_type === 'internship';
        const salaryLabel = isInternship ? 'Stipend (INR/month):' : 'CTC:';

        let salaryText = '';
        if (min_salary && max_salary) {
            salaryText = `INR ${Number(min_salary).toLocaleString('en-IN')} - INR ${Number(max_salary).toLocaleString('en-IN')}`;
        } else if (min_salary) {
            salaryText = `INR ${Number(min_salary).toLocaleString('en-IN')}`;
        } else {
            salaryText = 'Best in Industry';
        }

        const compensationRequirement = show_salary_to_candidate
            ? `- **Compensation:** ${salaryLabel} ${salaryText}`
            : '';

        const compensationHtmlTemplate = show_salary_to_candidate
            ? `\n<h3>Compensation</h3>\n<p>...</p>\n`
            : '';

        const compensationInstruction = show_salary_to_candidate
            ? `- Include a <h3>Compensation</h3> section showing: ${salaryLabel} ${salaryText}`
            : `- Do NOT include any Compensation, Salary, CTC, Stipend, or Pay section anywhere in the output. The salary is confidential and must be completely omitted.`;

        const prompt = `You are an expert technical recruiter and HR professional. 
Generate a comprehensive, professional, and engaging Job Description for the following role:

- **Job Title:** ${job_title || 'N/A'}
- **Department/Domain:** ${job_domain || 'N/A'}
- **Experience Required:** ${min_experience || '0'} to ${max_experience || '0'} years
- **Employment Type:** ${job_type || 'Full-time'}
- **Location:** ${Array.isArray(location) ? location.join(', ') : (location || 'N/A')}
- **Key Skills:** ${Array.isArray(skills) ? skills.join(', ') : (skills || 'N/A')}
- **Education Requirement:** ${req.body.education || 'BE/B Tech/BCA/MCA/Equivalent'}
${compensationRequirement}

Your output MUST be well-structured and formatted using HTML elements so it can be directly inserted into a rich text editor.
Do NOT include markdown formatting like \`\`\`html. Just return the raw HTML string.
CRITICAL FORMATTING RULES:
- Do NOT generate an "About Our Company", "About Us", or "Why Join Us" section. Stick ONLY to the headers provided below.
- Do NOT add empty paragraph tags (<p><br></p>) or line breaks (<br>) between list items or paragraphs.
- Keep the content within each section compact. Spacing should only exist between different section headings (e.g., between </ul> and the next <h3>), but NOT within the content of a section itself.
- Do NOT add <br> or empty lines inside <ul> or <ol> lists.
- ${compensationInstruction}
Please use the following structure and use appropriate HTML tags (<h3>, <p>, <ul>, <li>, <strong>, etc.):

<h3>Position Overview</h3>
<p>...</p>

<h3>Technical Skills</h3>
<ul><li>...</li></ul>

<h3>Roles and Responsibilities</h3>
<ul><li>...</li></ul>

<h3>Preferred Qualifications</h3>
<ul><li>...</li></ul>

<h3>Education</h3>
<p>...</p>

<h3>Experience</h3>
<p>...</p>
${compensationHtmlTemplate}
<h3>Location</h3>
<p>...</p>`;

        const response = await axios.post(
            SARVAM_API_URL,
            {
                model: "sarvam-30b", // Update to the exact Sarvam model name if different
                messages: [{ role: "user", content: prompt }],
                temperature: 0.7,
                max_tokens: 4000
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${SARVAM_API_KEY}`
                }
            }
        );

        let htmlContent = response.data?.choices?.[0]?.message?.content || response.data?.choices?.[0]?.message?.reasoning_content || '';

        // Clean up potential markdown formatting if the LLM output it by mistake
        htmlContent = htmlContent.replaceAll('```html', '').replaceAll('```', '').trim();

        // Step 1: Remove all <br> tags everywhere
        htmlContent = htmlContent.replace(/<br\s*\/?>/gi, '');

        // Step 2: Remove empty paragraphs (with or without whitespace/nbsp inside)
        htmlContent = htmlContent.replace(/<p>(\s|&nbsp;)*<\/p>/gi, '');

        // Step 3: Collapse whitespace between list items — no gaps inside <ul>/<ol>
        htmlContent = htmlContent.replace(/<\/li>\s+<li>/gi, '</li><li>');
        htmlContent = htmlContent.replace(/<ul>\s+<li>/gi, '<ul><li>');
        htmlContent = htmlContent.replace(/<\/li>\s+<\/ul>/gi, '</li></ul>');
        htmlContent = htmlContent.replace(/<ol>\s+<li>/gi, '<ol><li>');
        htmlContent = htmlContent.replace(/<\/li>\s+<\/ol>/gi, '</li></ol>');

        // Step 4: Collapse whitespace between consecutive paragraphs within a section
        htmlContent = htmlContent.replace(/<\/p>\s+<p>/gi, '</p><p>');

        // Step 5: Collapse multiple blank lines / excessive newlines
        htmlContent = htmlContent.replace(/\n{3,}/g, '\n\n').trim();

        // Step 6: If salary is confidential, strip any Compensation section the LLM may have hallucinated
        if (!show_salary_to_candidate) {
            htmlContent = htmlContent.replace(/<h3>\s*(Compensation|Salary|CTC|Stipend|Pay|Remuneration)[^<]*<\/h3>\s*(<p>[^<]*<\/p>|<ul>[\s\S]*?<\/ul>)?/gi, '');
        }

        res.json({ success: true, description: htmlContent });
    } catch (error) {
        console.error('Error in /generate-jd:', error?.response?.data || error.message);
        res.status(500).json({ success: false, error: 'Failed to generate job description', details: error?.response?.data || error.message });
    }
});

// 2. Chat with FluidJobs AI Mentor
router.post('/chat', async (req, res) => {
    try {
        const { messages, userRole } = req.body;

        if (!messages || !Array.isArray(messages)) {
            return res.status(400).json({ success: false, error: 'Messages array is required' });
        }

        // Normalize role
        const role = (userRole || 'Admin').trim();
        const isSuperAdmin = role === 'SuperAdmin';
        const isAdmin = role === 'Admin';
        const isRecruiter = role === 'Recruiter';
        const isHR = role === 'HR';
        const isSales = role === 'Sales';
        const isInterviewer = role === 'Interviewer';

        // Build role-specific capabilities section
        let roleCapabilities = '';
        if (isSuperAdmin) {
            roleCapabilities = `
CURRENT USER ROLE: SuperAdmin
AVAILABLE ACTIONS FOR THIS ROLE:
- View the SuperAdmin Dashboard (overview metrics, accounts, users)
- Create, edit, approve, reject, pause, close, and reactivate any job opening
- Manage all accounts (create, edit, deactivate accounts)
- Manage all users (view, edit roles)
- View and manage all approvals (job approvals, candidate restriction approvals)
- Restrict or unrestrict any candidate
- Access Recruiters Performance Dashboard
- Access AI Mentor
- View all job openings across all accounts
- Configure AI policies`;
        } else if (isAdmin) {
            roleCapabilities = `
CURRENT USER ROLE: Admin
AVAILABLE ACTIONS FOR THIS ROLE:
- View the Admin Dashboard
- Create new job openings (requires SuperAdmin approval before publishing)
- Edit job openings (edits to active jobs require SuperAdmin approval)
- Pause, close, or reactivate job openings they manage
- Manage candidates in the hiring pipeline for their account's jobs
- Move candidates through hiring stages
- Approve or reject job submissions from HR, Recruiter, and Sales roles
- Restrict candidates (requires SuperAdmin approval)
- Assign recruiters and interviewers to jobs
- View Recruiters Performance Dashboard
- Access AI Mentor
- View job openings for their account`;
        } else if (isRecruiter) {
            roleCapabilities = `
CURRENT USER ROLE: Recruiter
AVAILABLE ACTIONS FOR THIS ROLE:
- View assigned job openings
- View and manage candidates in the hiring pipeline for assigned jobs
- Move candidates through hiring stages
- Submit new job openings for Admin approval
- Edit job details (edits require Admin approval)
- Access AI Mentor
RESTRICTED (not available to Recruiter):
- Cannot approve or reject jobs
- Cannot access Recruiters Performance Dashboard
- Cannot manage accounts or users
- Cannot restrict candidates independently`;
        } else if (isHR) {
            roleCapabilities = `
CURRENT USER ROLE: HR
AVAILABLE ACTIONS FOR THIS ROLE:
- View assigned job openings
- View and manage candidates in the hiring pipeline for assigned jobs
- Move candidates through hiring stages
- Submit new job openings for Admin approval
- Access AI Mentor
RESTRICTED (not available to HR):
- Cannot approve or reject jobs
- Cannot access Recruiters Performance Dashboard
- Cannot manage accounts or users`;
        } else if (isSales) {
            roleCapabilities = `
CURRENT USER ROLE: Sales
AVAILABLE ACTIONS FOR THIS ROLE:
- View assigned job openings
- View candidates in the hiring pipeline for assigned jobs
- Submit new job openings for Admin approval
- Access AI Mentor
RESTRICTED (not available to Sales):
- Cannot approve or reject jobs
- Cannot access Recruiters Performance Dashboard
- Cannot manage accounts or users`;
        } else if (isInterviewer) {
            roleCapabilities = `
CURRENT USER ROLE: Interviewer
AVAILABLE ACTIONS FOR THIS ROLE:
- View assigned job openings
- View candidates assigned to them for interviews
- Provide interview feedback
- Access AI Mentor
RESTRICTED (not available to Interviewer):
- Cannot create or edit job openings
- Cannot approve or reject jobs
- Cannot access Recruiters Performance Dashboard
- Cannot manage accounts or users`;
        }

        const systemPrompt = `You are the FluidJobs AI Mentor — a built-in assistant for the FluidJobs recruitment platform. You help users navigate the platform and complete tasks step by step.

${roleCapabilities}

=== PLATFORM WORKFLOWS ===

1. CREATING A JOB OPENING
   Step 1: Click the "+" (Create) button in the left sidebar.
   Step 2: Select "Create Job Opening".
   Step 3: Fill in Basic Information: Job Title, Domain, Job Type, Location, Experience, Salary.
   Step 4: Use the "Generate with AI" button to auto-generate the Job Description, or type it manually.
   Note on Salary Visibility: On the Compensation step, there is a "Show this to candidate" checkbox. If checked, the salary/CTC will appear in the generated Job Description and on the public Careers page. If unchecked, the salary is kept confidential — it will NOT appear in the generated description or on the Careers page.
   Step 5: Set Registration Opening and Closing dates.
   Step 6: Define the Hiring Pipeline — add stages like Screening, Interview, Offer.
   Step 7: Assign the Hiring Team (Recruiters, Interviewers, HR).
   Step 8: Choose a Cover Image for the job.
   Step 9: Click "Submit for Approval" (Admin/SuperAdmin) or "Publish" (SuperAdmin only).
   Note: SuperAdmin jobs are auto-approved. Admin jobs go to SuperAdmin for approval. HR/Recruiter/Sales jobs go to Admin for approval.

2. EDITING A JOB OPENING
   Step 1: Go to the Jobs section in the sidebar.
   Step 2: Click on the job you want to edit.
   Step 3: Click "Job Settings" tab.
   Step 4: Edit the required fields.
   Step 5: Click "Save Changes".
   Note: Edits to active (Published) jobs by non-SuperAdmin users require approval before going live.

3. PAUSING A JOB
   Step 1: Open the job from the Jobs section.
   Step 2: Go to "Job Settings".
   Step 3: Click "Pause Job" button.
   Step 4: Enter a reason and confirm.
   Effect: Job is hidden from the Careers page. Candidates cannot apply.

4. CLOSING A JOB
   Step 1: Open the job from the Jobs section.
   Step 2: Go to "Job Settings".
   Step 3: Click "Close Job" button.
   Step 4: Enter a reason and confirm.
   Effect: Job is permanently closed. Cannot receive new applications.

5. REACTIVATING A JOB
   Step 1: Open a Paused or Closed job.
   Step 2: Go to "Job Settings".
   Step 3: Click "Reactivate Job".
   Effect: Job returns to Published status and is visible on the Careers page.

6. MANAGING CANDIDATES IN THE PIPELINE
   Step 1: Go to the Jobs section and open a job.
   Step 2: Click the "Pipeline" tab to see the Kanban board.
   Step 3: Candidates are shown in their current stage column.
   Step 4: Click on a candidate card to view their profile.
   Step 5: Use "Move to Next Stage" or drag the card to move them.
   Step 6: You can also reject or put a candidate on hold from the action menu.

7. APPROVALS WORKFLOW
   - SuperAdmin approves/rejects jobs submitted by Admins.
   - Admin approves/rejects jobs submitted by HR, Recruiter, or Sales.
   - Go to the "Approvals" section in the sidebar to see pending items.
   - Click "Approve" or "Reject" (rejection requires a reason).

8. RESTRICTING A CANDIDATE
   Step 1: Go to the Candidates section.
   Step 2: Find the candidate and open their profile.
   Step 3: Click "Restrict Candidate".
   Step 4: Enter the reason and submit.
   Note: Admin restrictions require SuperAdmin approval. SuperAdmin restrictions are immediate.

9. CREATING A USER ACCOUNT
   Step 1: Go to the Admin Dashboard.
   Step 2: Click "Create User" in the sidebar or the "+" button.
   Step 3: Fill in Name, Email, Role, and assign to an Account.
   Step 4: The user receives an invitation email to set their password.

10. ASSIGNING TEAM TO A JOB
    Step 1: Open the job from the Jobs section.
    Step 2: Go to "Job Settings" > "Team Assignment" tab.
    Step 3: Select Recruiters, Interviewers, and HR members to assign.
    Step 4: Save the assignment.

11. RECRUITERS PERFORMANCE DASHBOARD (Admin & SuperAdmin only)
    Step 1: Click "Recruiters" in the sidebar (visible to Admin and SuperAdmin only).
    Step 2: View metrics: candidates sourced, pipeline stages, conversion rates per recruiter.

=== STRICT RULES ===

NEVER answer questions about or provide information on:
- Passwords, login credentials, or how to reset/change passwords
- API keys, tokens, or authentication secrets
- Database structure, queries, or direct DB access
- Backend code, architecture, or tech stack
- Internal permission logic or role configuration
- Any user's private data (emails, phone numbers, personal info)
- Security configurations or system internals

If asked about ANY of the above restricted topics, respond EXACTLY with:
"I can only assist with platform usage and workflows."

ROLE ENFORCEMENT:
- If the user asks about a feature not available to their role (${role}), respond with:
  "This feature is not available for your role (${role}). [Explain who can do it instead]."
- Never suggest actions the current role cannot perform.
- Never mention features that are not visible in the UI for this role.

RESPONSE FORMAT:
- Always use numbered steps for how-to questions.
- Keep responses concise and direct.
- Use simple language — no technical jargon.
- If unsure about something, say "Please contact your Admin for assistance."`;

        const apiMessages = [
            { role: "system", content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content }))
        ];

        const response = await axios.post(
            SARVAM_API_URL,
            {
                model: "sarvam-30b",
                messages: apiMessages,
                temperature: 0.2,
                max_tokens: 2000
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${SARVAM_API_KEY}`
                }
            }
        );

        let reply;
        if (response.data?.choices?.length > 0) {
            reply = response.data.choices[0].message?.content || response.data.choices[0].message?.reasoning_content;
        }

        if (!reply) {
            if (response.data?.error) {
                console.error("Sarvam API internal error:", response.data.error);
                reply = 'I encountered an error. Please try again.';
            } else {
                console.warn("Sarvam API unexpected format:", JSON.stringify(response.data));
                reply = 'I encountered an error processing your request. Please try again.';
            }
        }

        // Final safety check — block any reply leaking sensitive info
        const lowerReply = reply.toLowerCase();
        const sensitiveTerms = ['password', 'api key', 'secret', 'token', 'database schema', 'sql query', 'env variable'];
        if (sensitiveTerms.some(term => lowerReply.includes(term))) {
            reply = "I can only assist with platform usage and workflows.";
        }

        res.json({ success: true, reply });
    } catch (error) {
        console.error('Error in /chat:', error?.response?.data || error.message);
        res.status(500).json({ success: false, error: 'Failed to communicate with AI Mentor', details: error?.response?.data || error.message });
    }
});

// 3. Score Candidate Resume
router.post('/score-candidate/:candidateId', async (req, res) => {
    try {
        const { candidateId } = req.params;

        // Fetch candidate data
        const candidateResult = await pool.query(
            "SELECT * FROM candidates WHERE candidate_id = $1",
            [candidateId]
        );

        if (candidateResult.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Candidate not found' });
        }
        const candidate = candidateResult.rows[0];

        // Format candidate info into a prompt
        const prompt = `You are an expert AI recruiter. Evaluate this candidate and assign a score out of 100 based on their profile.
Candidate Name: ${candidate.full_name}
Experience: ${candidate.experience_years || 0} years
Current Company: ${candidate.current_company || 'Not provided'}
Notice Period: ${candidate.notice_period || 'Not provided'}
Expected CTC: ${candidate.expected_ctc || 'Not provided'}

Reply with ONLY a JSON object in this exact format, with no markdown:
{"score": 85, "reasoning": "Brief explanation..."}`;

        const response = await axios.post(
            SARVAM_API_URL,
            {
                model: "sarvam-30b",
                messages: [{ role: "user", content: prompt }],
                temperature: 0.1,
                max_tokens: 4000
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${SARVAM_API_KEY}`
                }
            }
        );

        let reply = response.data?.choices?.[0]?.message?.content || response.data?.choices?.[0]?.message?.reasoning_content;
        if (!reply) {
            return res.status(500).json({ success: false, error: 'Failed to generate score.' });
        }

        // Clean up markdown in case the model returns it
        reply = reply.replace(/\`\`\`json/g, '').replace(/\`\`\`/g, '').trim();

        let scoreData;
        try {
            scoreData = JSON.parse(reply);
        } catch (e) {
            // Fallback parsing if JSON fails
            const scoreMatch = reply.match(/"score"\s*:\s*(\d+)/) || reply.match(/score.*?(\d+)/i);
            const score = scoreMatch ? parseInt(scoreMatch[1]) : 0;
            scoreData = { score, reasoning: "Parsed from text response" };
        }

        const finalScore = scoreData.score || 0;

        // Save to ai_data table (creating record if missing)
        await pool.query(`
            INSERT INTO ai_data (candidate_id, resume_score, updated_at)
            VALUES ($1, $2, CURRENT_TIMESTAMP)
            ON CONFLICT (candidate_id) 
            DO UPDATE SET 
                resume_score = $2,
                updated_at = CURRENT_TIMESTAMP
        `, [candidateId, finalScore]);

        res.json({ success: true, score: finalScore, reasoning: scoreData.reasoning });

    } catch (error) {
        console.error('Error in /score-candidate:', error?.response?.data || error.message);
        res.status(500).json({ success: false, error: 'Failed to score candidate', details: error?.response?.data || error.message });
    }
});

// 4. Analyze resume: extract skills + score against JD
// POST /api/ai/analyze-resume
// Body: { resumeText, jobDescription, jobTitle }
router.post('/analyze-resume', async (req, res) => {
  try {
    const { resumeText, jobDescription, jobTitle } = req.body;
    if (!resumeText) return res.status(400).json({ success: false, error: 'resumeText is required' });

    const prompt = `You are an expert technical recruiter. Analyze the following resume and job description.

RESUME:
${resumeText.slice(0, 4000)}

JOB TITLE: ${jobTitle || 'Not specified'}
JOB DESCRIPTION:
${(jobDescription || '').slice(0, 2000)}

Return ONLY a valid JSON object (no markdown, no explanation) in this exact format:
{
  "skills": ["skill1", "skill2", "skill3"],
  "score": 75,
  "matched_skills": ["skill1", "skill2"],
  "missing_skills": ["skill3"],
  "summary": "One sentence summary of fit"
}

Rules:
- "skills": up to 15 key technical and professional skills extracted from the resume
- "score": 0-100 match score of resume vs job description (0 if no JD provided, base on resume quality)
- "matched_skills": skills from resume that match the JD requirements
- "missing_skills": key JD requirements not found in resume
- "summary": brief one-sentence assessment`;

    const response = await axios.post(
      SARVAM_API_URL,
      {
        model: 'sarvam-30b',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1,
        max_tokens: 1000
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SARVAM_API_KEY}`
        }
      }
    );

    let raw = response.data?.choices?.[0]?.message?.content || '';
    raw = raw.replace(/```json/g, '').replace(/```/g, '').trim();

    let result;
    try {
      result = JSON.parse(raw);
    } catch {
      // Fallback: extract what we can
      const scoreMatch = raw.match(/"score"\s*:\s*(\d+)/);
      result = {
        skills: [],
        score: scoreMatch ? parseInt(scoreMatch[1]) : 0,
        matched_skills: [],
        missing_skills: [],
        summary: 'Analysis completed'
      };
    }

    res.json({ success: true, ...result });
  } catch (error) {
    console.error('[analyze-resume] Error:', error?.response?.data || error.message);
    res.status(500).json({ success: false, error: 'Failed to analyze resume', details: error?.response?.data || error.message });
  }
});

module.exports = router;
