// Sends candidates to the Fluid.live AI calling agent for a verification call.
// Fire-and-forget: never throws, never delays the request that triggered it.
// Does nothing unless CALLING_AGENT_URL and CALLING_AGENT_API_KEY are set.
const pool = require('../config/database');
const { isRestricted } = require('./candidateRestriction');

// Fields the call reads out and confirms. Column -> agent variable.
const CONFIRMED_FIELDS = {
  experience_years: 'portal_experience',
  notice_period: 'portal_notice_period',
  mode_of_job: 'portal_work_mode',
};

function toE164India(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits.length >= 10 ? `+${digits}` : null;
}

async function sendToCallingAgent(candidateId, jobId, reason) {
  const base = process.env.CALLING_AGENT_URL;
  const apiKey = process.env.CALLING_AGENT_API_KEY;
  if (!base || !apiKey) return { skipped: 'not_configured' };

  const { rows } = await pool.query(
    `SELECT c.candidate_id, c.full_name, c.email,
            COALESCE(NULLIF(c.phone_number, ''), c.phone) AS phone,
            COALESCE(c.experience_years::text, c.experience::text) AS experience,
            c.notice_period,
            COALESCE(NULLIF(c.work_mode, ''), NULLIF(c.mode_of_job, '')) AS work_mode, -- careers form writes work_mode, admin edits write mode_of_job
            j.id AS job_id, j.title AS job_title
       FROM candidates c
       LEFT JOIN LATERAL (
         SELECT je.id, je.title FROM jobs_enhanced je
          WHERE je.id = COALESCE($2::int,
                  (SELECT ja.job_id FROM job_applications ja
                    WHERE ja.candidate_id = c.candidate_id ORDER BY ja.applied_at DESC NULLS LAST LIMIT 1))
       ) j ON true
      WHERE c.candidate_id = $1`,
    [String(candidateId), jobId ? parseInt(jobId, 10) : null]
  );
  const c = rows[0];
  if (!c) return { skipped: 'candidate_not_found' };
  const phone = toE164India(c.phone);
  if (!phone) return { skipped: 'no_phone' };
  if (await isRestricted(c.candidate_id, c.email, c.phone)) return { skipped: 'restricted' };

  // One open verification per candidate: repeat triggers reuse it instead of stacking rows.
  const open = await pool.query(
    `SELECT id FROM verification_calls
      WHERE candidate_id = $1 AND status IN ('requested', 'calling', 'retry_scheduled', 'callback')
      ORDER BY id DESC LIMIT 1`,
    [c.candidate_id]
  );
  let callId = open.rows[0]?.id;
  if (callId) {
    await pool.query(
      `UPDATE verification_calls SET reason = $2, job_id = COALESCE($3, job_id), updated_at = NOW() WHERE id = $1`,
      [callId, reason, c.job_id]
    );
  } else {
    callId = (await pool.query(
      `INSERT INTO verification_calls (candidate_id, job_id, reason, status) VALUES ($1, $2, $3, 'requested') RETURNING id`,
      [c.candidate_id, c.job_id, reason]
    )).rows[0].id;
  }

  try {
    await postLead(base, apiKey, c, phone, reason);
  } catch (err) {
    // Don't leave the profile promising a call. One the agent already accepted (retry, callback) stays as it is.
    await pool.query(`UPDATE verification_calls SET status = 'not_sent', updated_at = NOW() WHERE id = $1 AND status = 'requested'`, [callId]);
    throw err;
  }
  return { sent: true };
}

async function postLead(base, apiKey, c, phone, reason) {
  const resp = await fetch(`${base.replace(/\/$/, '')}/api/integrations/ats/leads`, {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify({
      name: c.full_name,
      phone,
      email: c.email || undefined,
      applied_role: c.job_title || '',
      portal_experience: c.experience ? `${Number(c.experience) || c.experience} years` : '',
      portal_notice_period: c.notice_period || '',
      portal_work_mode: c.work_mode || '',
      candidate_id: c.candidate_id,
      job_id: c.job_id,
      reason,
      ...(process.env.CALLING_AGENT_CAMPAIGN_ID ? { campaignId: process.env.CALLING_AGENT_CAMPAIGN_ID } : {}),
    }),
  });
  if (!resp.ok) throw new Error(`calling agent HTTP ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
}

function notifyCallingAgent(candidateId, jobId, reason) {
  setImmediate(() => {
    sendToCallingAgent(candidateId, jobId, reason)
      .then(r => r?.skipped && r.skipped !== 'not_configured' &&
        console.warn(`[calling-agent] ${candidateId}: skipped (${r.skipped})`))
      .catch(err => console.warn(`[calling-agent] ${candidateId}: ${err.message}`));
  });
}

// True when an Admin/SuperAdmin edit changed a field the call confirms.
function confirmedFieldChanged(oldRow, newFields) {
  const norm = v => {
    if (v === null || v === undefined || v === '') return '';
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : String(v).trim().toLowerCase();
  };
  return Object.keys(CONFIRMED_FIELDS).some(col =>
    newFields[col] !== undefined && norm(oldRow[col]) !== norm(newFields[col]));
}

function isApproverRole(role) {
  return ['admin', 'superadmin'].includes(String(role || '').toLowerCase());
}

module.exports = { notifyCallingAgent, sendToCallingAgent, confirmedFieldChanged, isApproverRole, CONFIRMED_FIELDS, toE164India };
