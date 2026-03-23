const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

// Role guard — Admin and SuperAdmin only
const requireAdminOrAbove = (req, res, next) => {
  const role = (req.user && req.user.role) || '';
  if (!['Admin', 'SuperAdmin', 'superadmin'].includes(role)) {
    return res.status(403).json({ success: false, message: 'Access denied. Admin or SuperAdmin role required.' });
  }
  next();
};

// GET /api/recruiters-analytics?period=week|month|all
router.get('/', authenticateToken, requireAdminOrAbove, async (req, res) => {
  try {
    const { period } = req.query;
    const isSuperAdmin = ['SuperAdmin', 'superadmin'].includes(req.user.role);

    let cutoff = null;
    if (period === 'week') cutoff = "NOW() - INTERVAL '7 days'";
    else if (period === 'month') cutoff = "NOW() - INTERVAL '30 days'";

    // For Admin: scope to their account(s)
    let accountFilter = '';
    if (!isSuperAdmin) {
      const acctRes = await pool.query(
        'SELECT account_id FROM account_users WHERE user_id = $1',
        [req.user.id]
      );
      const accountIds = acctRes.rows.map(r => r.account_id);
      if (accountIds.length > 0) {
        accountFilter = `AND j.account_id = ANY(ARRAY[${accountIds.join(',')}])`;
      }
    }

    // ── Summary ────────────────────────────────────────────────────────────────
    // Total assigned users: anyone in team_assignments across all jobs in scope
    const totalRecruitersRes = await pool.query(`
      SELECT COUNT(DISTINCT (kv.key)::int) AS cnt
      FROM jobs_enhanced j,
           jsonb_each(j.team_assignments) AS kv
      WHERE j.team_assignments IS NOT NULL
        AND j.team_assignments != '{}'::jsonb
        ${accountFilter}
    `);

    const assignedRes = await pool.query(`
      SELECT COUNT(DISTINCT jca.candidate_id) AS cnt
      FROM job_candidate_assignments jca
      JOIN jobs_enhanced j ON j.id = jca.job_id
      WHERE 1=1 ${accountFilter}
      ${cutoff ? `AND jca.assigned_at >= ${cutoff}` : ''}
    `);

    const unassignedRes = await pool.query(`
      SELECT COUNT(DISTINCT ja.candidate_id) AS cnt
      FROM job_applications ja
      JOIN jobs_enhanced j ON j.id = ja.job_id
      WHERE NOT EXISTS (
        SELECT 1 FROM job_candidate_assignments jca2
        WHERE jca2.candidate_id = ja.candidate_id AND jca2.job_id = ja.job_id
      )
      ${accountFilter}
      ${cutoff ? `AND ja.applied_at >= ${cutoff}` : ''}
    `);

    const agingRes = await pool.query(`
      SELECT COALESCE(
        ROUND(AVG(EXTRACT(EPOCH FROM (NOW() - ja.applied_at)) / 86400))::int, 0
      ) AS avg_days
      FROM job_applications ja
      JOIN jobs_enhanced j ON j.id = ja.job_id
      LEFT JOIN candidate_pipeline_stages cps
        ON cps.candidate_id = ja.candidate_id AND cps.job_id = ja.job_id
      WHERE COALESCE(cps.current_stage, 'Applied')
            NOT IN ('Rejected', 'Dropped', 'Joined', 'Selected', 'No Show', 'Offer Extended')
      ${accountFilter}
      ${cutoff ? `AND ja.applied_at >= ${cutoff}` : ''}
    `);

    // ── Per-user performance ───────────────────────────────────────────────────
    // Source ALL users from team_assignments (no role filter) so every assigned
    // user appears regardless of their system role.
    const recruitersRes = await pool.query(`
      WITH recruiter_jobs AS (
        SELECT
          (kv.key)::int          AS user_id,
          j.id                   AS job_id,
          j.title                AS job_title,
          kv.value               AS responsibilities
        FROM jobs_enhanced j,
             jsonb_each(j.team_assignments) AS kv
        WHERE j.team_assignments IS NOT NULL
          AND j.team_assignments != '{}'::jsonb
          ${accountFilter}
      ),
      recruiter_candidates AS (
        SELECT
          rj.user_id,
          rj.job_id,
          cps.candidate_id,
          cps.current_stage,
          cps.updated_at,
          ja.applied_at
        FROM recruiter_jobs rj
        LEFT JOIN candidate_pipeline_stages cps ON cps.job_id = rj.job_id
        LEFT JOIN job_applications ja
          ON ja.candidate_id = cps.candidate_id AND ja.job_id = rj.job_id
        WHERE cps.candidate_id IS NOT NULL
          ${cutoff ? `AND (cps.updated_at >= ${cutoff} OR ja.applied_at >= ${cutoff})` : ''}
      )
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        -- Aggregate job assignments with responsibilities as JSON array
        json_agg(DISTINCT jsonb_build_object(
          'job_id',          rj.job_id,
          'job_title',       rj.job_title,
          'responsibilities', rj.responsibilities
        )) FILTER (WHERE rj.job_id IS NOT NULL)                            AS job_assignments,
        COUNT(DISTINCT rc.job_id)                                          AS jobs,
        COUNT(DISTINCT CASE WHEN rc.current_stage = 'Rejected'  THEN rc.candidate_id END) AS rejected,
        COUNT(DISTINCT CASE WHEN rc.current_stage = 'On Hold'   THEN rc.candidate_id END) AS on_hold,
        COUNT(DISTINCT CASE WHEN rc.current_stage = 'Dropped'   THEN rc.candidate_id END) AS dropped,
        COUNT(DISTINCT CASE WHEN rc.current_stage = 'Selected'  THEN rc.candidate_id END) AS selected,
        COUNT(DISTINCT CASE WHEN rc.current_stage IN ('Selected','Joined','Offer Extended') THEN rc.candidate_id END) AS placed,
        COUNT(DISTINCT CASE WHEN rc.current_stage = 'Joined'    THEN rc.candidate_id END) AS joined,
        COALESCE(
          ROUND(AVG(
            CASE WHEN rc.current_stage = 'Joined' AND rc.applied_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (rc.updated_at - rc.applied_at)) / 86400
            END
          ))::int, 0
        ) AS avg_hiring_time_days
      FROM recruiter_jobs rj
      JOIN users u ON u.id = rj.user_id
      LEFT JOIN recruiter_candidates rc ON rc.user_id = u.id
      GROUP BY u.id, u.name, u.email, u.role
      ORDER BY placed DESC, joined DESC, selected DESC
    `);

    res.json({
      success: true,
      summary: {
        totalRecruiters:           parseInt(totalRecruitersRes.rows[0]?.cnt)  || 0,
        totalAssignedCandidates:   parseInt(assignedRes.rows[0]?.cnt)         || 0,
        totalUnassignedCandidates: parseInt(unassignedRes.rows[0]?.cnt)       || 0,
        avgCandidateAgingDays:     parseInt(agingRes.rows[0]?.avg_days)       || 0,
      },
      recruiters: recruitersRes.rows.map(r => ({
        id:                r.id,
        name:              r.name              || 'Unknown',
        email:             r.email             || '',
        role:              r.role              || 'User',
        jobAssignments:    Array.isArray(r.job_assignments) ? r.job_assignments : [],
        jobs:              parseInt(r.jobs)               || 0,
        rejected:          parseInt(r.rejected)           || 0,
        onHold:            parseInt(r.on_hold)            || 0,
        dropped:           parseInt(r.dropped)            || 0,
        selected:          parseInt(r.selected)           || 0,
        placed:            parseInt(r.placed)             || 0,
        joined:            parseInt(r.joined)             || 0,
        avgHiringTimeDays: parseInt(r.avg_hiring_time_days) || 0,
      }))
    });

  } catch (error) {
    console.error('[recruiters-analytics] Error:', error.message, error.stack);
    res.status(500).json({ success: false, message: 'Failed to fetch recruiter analytics.', error: error.message });
  }
});

// GET /api/recruiters-analytics/by-job/:jobId?period=week|month|all
// Returns recruiters assigned to a specific job with their performance metrics for that job
router.get('/by-job/:jobId', authenticateToken, async (req, res) => {
  try {
    const { jobId } = req.params;
    const { period } = req.query;

    let cutoff = null;
    if (period === 'week') cutoff = "NOW() - INTERVAL '7 days'";
    else if (period === 'month') cutoff = "NOW() - INTERVAL '30 days'";

    // Fetch team_assignments for this job
    const jobRes = await pool.query(
      'SELECT team_assignments FROM jobs_enhanced WHERE id = $1',
      [jobId]
    );
    if (!jobRes.rows.length || !jobRes.rows[0].team_assignments) {
      return res.json({ success: true, recruiters: [] });
    }

    const teamAssignments = jobRes.rows[0].team_assignments; // { userId: [responsibilities] }
    const userIds = Object.keys(teamAssignments).map(Number).filter(Boolean);
    if (!userIds.length) return res.json({ success: true, recruiters: [] });

    // Fetch user details + per-job metrics in one query
    const recruitersRes = await pool.query(`
      WITH job_candidates AS (
        SELECT
          cps.candidate_id,
          cps.current_stage,
          cps.updated_at,
          ja.applied_at
        FROM candidate_pipeline_stages cps
        LEFT JOIN job_applications ja
          ON ja.candidate_id = cps.candidate_id AND ja.job_id = cps.job_id
        WHERE cps.job_id = $1
          ${cutoff ? `AND (cps.updated_at >= ${cutoff} OR ja.applied_at >= ${cutoff})` : ''}
      )
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        COUNT(DISTINCT CASE WHEN jc.current_stage = 'Rejected'  THEN jc.candidate_id END) AS rejected,
        COUNT(DISTINCT CASE WHEN jc.current_stage = 'On Hold'   THEN jc.candidate_id END) AS on_hold,
        COUNT(DISTINCT CASE WHEN jc.current_stage = 'Dropped'   THEN jc.candidate_id END) AS dropped,
        COUNT(DISTINCT CASE WHEN jc.current_stage = 'Selected'  THEN jc.candidate_id END) AS selected,
        COUNT(DISTINCT CASE WHEN jc.current_stage IN ('Selected','Joined','Offer Extended') THEN jc.candidate_id END) AS placed,
        COUNT(DISTINCT CASE WHEN jc.current_stage = 'Joined'    THEN jc.candidate_id END) AS joined,
        COUNT(DISTINCT jc.candidate_id) AS total_managed,
        COALESCE(
          ROUND(AVG(
            CASE WHEN jc.current_stage = 'Joined' AND jc.applied_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (jc.updated_at - jc.applied_at)) / 86400
            END
          ))::int, 0
        ) AS avg_hiring_time_days
      FROM users u
      LEFT JOIN job_candidates jc ON true
      WHERE u.id = ANY($2::int[])
      GROUP BY u.id, u.name, u.email, u.role
      ORDER BY placed DESC, joined DESC, selected DESC
    `, [jobId, userIds]);

    const recruiters = recruitersRes.rows.map(r => ({
      id:                r.id,
      name:              r.name              || 'Unknown',
      email:             r.email             || '',
      role:              r.role              || 'Recruiter',
      responsibilities:  teamAssignments[String(r.id)] || [],
      totalManaged:      parseInt(r.total_managed)       || 0,
      rejected:          parseInt(r.rejected)            || 0,
      onHold:            parseInt(r.on_hold)             || 0,
      dropped:           parseInt(r.dropped)             || 0,
      selected:          parseInt(r.selected)            || 0,
      placed:            parseInt(r.placed)              || 0,
      joined:            parseInt(r.joined)              || 0,
      avgHiringTimeDays: parseInt(r.avg_hiring_time_days) || 0,
    }));

    res.json({ success: true, recruiters });
  } catch (error) {
    console.error('[recruiters-analytics/by-job] Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch job recruiter analytics.', error: error.message });
  }
});

module.exports = router;
