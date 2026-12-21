// AI verification calls: results from the Fluid.live calling agent, and the
// Admin/SuperAdmin review of any corrections a candidate gave on the call.
// Corrections are never applied automatically: they wait for approval.
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const { isApproverRole } = require('../utils/callingAgent');
const { emit } = require('../services/realtimeService');

// Column -> label and the variable names the voice agent may report a corrected value under.
const CORRECTABLE = {
  experience_years: { label: 'Experience (Years)', keys: ['corrected_experience', 'confirmed_experience'] },
  notice_period: { label: 'Notice Period', keys: ['corrected_notice_period', 'confirmed_notice_period'] },
  mode_of_job: { label: 'Work Mode', keys: ['corrected_work_mode', 'confirmed_work_mode'] },
};
const NO_ANSWER = new Set(['', 'not specified', 'same', 'unchanged', 'no change', 'na', 'n/a', 'none', 'null', 'undefined']);
const OPEN_STATUSES = ['requested', 'calling', 'retry_scheduled', 'callback'];

function secretMatches(provided, expected) {
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Compares what the candidate said with what FluidJobs holds; returns only real differences.
function proposeChanges(vars, current) {
  const changes = {};
  for (const [col, { label, keys }] of Object.entries(CORRECTABLE)) {
    const raw = keys.map(k => vars?.[k]).find(v => v !== undefined && v !== null && typeof v !== 'boolean');
    if (raw === undefined || NO_ANSWER.has(String(raw).trim().toLowerCase())) continue;
    let to = String(raw).trim();
    let same;
    if (col === 'experience_years') {
      const n = parseFloat(to.match(/\d+(\.\d+)?/)?.[0]);
      if (!Number.isFinite(n)) continue;
      to = n;
      same = current[col] !== null && Number(current[col]) === n;
    } else {
      same = String(current[col] || '').trim().toLowerCase() === to.toLowerCase();
    }
    if (!same) changes[col] = { label, from: current[col] ?? null, to };
  }
  return changes;
}

// POST /api/integrations/calling-agent/result — called by the calling agent after every call.
router.post('/integrations/calling-agent/result', async (req, res) => {
  const expected = process.env.CALLING_AGENT_WEBHOOK_SECRET;
  if (!expected) return res.status(503).json({ success: false, error: 'CALLING_AGENT_WEBHOOK_SECRET is not configured' });
  if (!secretMatches(req.headers['x-webhook-secret'], expected)) {
    return res.status(401).json({ success: false, error: 'Invalid webhook secret' });
  }

  try {
    const p = req.body || {};
    const meta = p.lead?.metadata || {};
    const candidateId = meta.fluidjobs_candidate_id;
    if (!candidateId) return res.status(202).json({ success: true, ignored: 'not a FluidJobs candidate' });

    const vars = p.extractedVariables || {};
    const answered = p.status === 'completed' && p.outcome !== 'unreachable';
    const status = p.queueStatus || (answered ? 'completed' : 'retry_scheduled');

    const candidate = (await pool.query(
      `SELECT candidate_id, experience_years, notice_period,
              COALESCE(NULLIF(work_mode, ''), NULLIF(mode_of_job, '')) AS mode_of_job
         FROM candidates WHERE candidate_id = $1`,
      [String(candidateId)]
    )).rows[0];
    if (!candidate) return res.status(202).json({ success: true, ignored: 'candidate not found' });

    const changes = answered ? proposeChanges(vars, candidate) : {};
    const hasChanges = Object.keys(changes).length > 0;
    const summary = vars.discrepancy_reason || vars.summary || vars.call_summary || null;

    let row = (await pool.query(
      `SELECT id FROM verification_calls WHERE candidate_id = $1 AND status = ANY($2) ORDER BY id DESC LIMIT 1`,
      [candidate.candidate_id, OPEN_STATUSES]
    )).rows[0];
    if (!row) {
      row = (await pool.query(
        `INSERT INTO verification_calls (candidate_id, job_id, reason, status) VALUES ($1, $2, 'agent', 'calling') RETURNING id`,
        [candidate.candidate_id, meta.fluidjobs_job_id ? parseInt(meta.fluidjobs_job_id, 10) : null]
      )).rows[0];
    }

    await pool.query(
      `UPDATE verification_calls
          SET status = $2, outcome = $3, attempt_count = $4, max_attempts = $5, next_attempt_at = $6,
              external_call_id = $7, summary = COALESCE($8, summary),
              proposed_changes = CASE WHEN $9::jsonb IS NULL THEN proposed_changes ELSE $9::jsonb END,
              review_status = CASE WHEN $9::jsonb IS NULL THEN review_status ELSE 'pending' END,
              updated_at = NOW()
        WHERE id = $1`,
      [row.id, status, p.outcome || null, p.attemptCount ?? null, p.maxAttempts ?? null, p.nextAttemptAt || null,
        p.callId || null, summary, hasChanges ? JSON.stringify(changes) : null]
    );

    emit('candidate_updated', { accountId: null, candidateId: candidate.candidate_id });
    res.json({ success: true, verificationId: row.id, status, proposedChanges: changes });
  } catch (err) {
    console.error('[calling-agent result]', err);
    res.status(500).json({ success: false, error: 'Failed to record call result' });
  }
});

// GET /api/verification-calls/candidate/:candidateId — latest verifications for one candidate.
router.get('/verification-calls/candidate/:candidateId', authenticateToken, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM verification_calls WHERE candidate_id = $1 ORDER BY id DESC LIMIT 5`,
      [req.params.candidateId]
    );
    res.json({ success: true, data: rows, canReview: isApproverRole(req.user?.role) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/verification-calls/pending — corrections waiting for review.
router.get('/verification-calls/pending', authenticateToken, async (req, res) => {
  if (!isApproverRole(req.user?.role)) return res.status(403).json({ success: false, error: 'Admin or SuperAdmin only' });
  const { rows } = await pool.query(
    `SELECT v.*, c.full_name FROM verification_calls v JOIN candidates c USING (candidate_id)
      WHERE v.review_status = 'pending' ORDER BY v.updated_at DESC`
  );
  res.json({ success: true, data: rows });
});

// POST /api/verification-calls/:id/approve — apply the corrections. Body { fields?: [column] } approves a subset.
router.post('/verification-calls/:id/approve', authenticateToken, async (req, res) => {
  if (!isApproverRole(req.user?.role)) return res.status(403).json({ success: false, error: 'Admin or SuperAdmin only' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const v = (await client.query(
      `SELECT * FROM verification_calls WHERE id = $1 AND review_status = 'pending' FOR UPDATE`, [req.params.id]
    )).rows[0];
    if (!v) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'No pending corrections for this call' });
    }

    const wanted = Array.isArray(req.body?.fields) ? req.body.fields : Object.keys(v.proposed_changes || {});
    const apply = Object.entries(v.proposed_changes || {}).filter(([col]) => wanted.includes(col) && CORRECTABLE[col]);
    const reviewer = req.user?.name || req.user?.email || 'Admin';

    for (const [col, change] of apply) {
      // Columns come from the CORRECTABLE whitelist only. Writing here does not trigger a new call.
      // Work mode lives in two columns (careers form vs admin edit); keep them in step.
      const set = col === 'mode_of_job' ? 'mode_of_job = $2, work_mode = $2' : `${col} = $2`;
      await client.query(`UPDATE candidates SET ${set}, updated_at = NOW() WHERE candidate_id = $1`, [v.candidate_id, change.to]);
      await client.query(
        `INSERT INTO candidate_edit_history
           (candidate_id, job_id, field_name, field_label, old_value, new_value, edited_by_id, edited_by, edited_by_role)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [v.candidate_id, v.job_id, col, change.label, change.from === null ? null : String(change.from), String(change.to),
          String(req.user?.id || ''), `${reviewer} (from AI verification call)`, req.user?.role || '']
      );
    }

    await client.query(
      `UPDATE verification_calls SET review_status = 'approved', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [v.id, reviewer]
    );
    await client.query('COMMIT');
    emit('candidate_updated', { accountId: null, candidateId: v.candidate_id });
    res.json({ success: true, applied: apply.map(([col]) => col) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/verification-calls/:id/reject — keep the current data.
router.post('/verification-calls/:id/reject', authenticateToken, async (req, res) => {
  if (!isApproverRole(req.user?.role)) return res.status(403).json({ success: false, error: 'Admin or SuperAdmin only' });
  const { rowCount } = await pool.query(
    `UPDATE verification_calls SET review_status = 'rejected', reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND review_status = 'pending'`,
    [req.params.id, req.user?.name || req.user?.email || 'Admin']
  );
  if (!rowCount) return res.status(404).json({ success: false, error: 'No pending corrections for this call' });
  res.json({ success: true });
});

module.exports = router;
module.exports.proposeChanges = proposeChanges;
