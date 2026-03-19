const express = require('express');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Get all pipeline stages for a candidate across all jobs (for Manage Candidates profile view)
router.get('/by-candidate/:candidateId', authenticateToken, async (req, res) => {
    try {
        const { candidateId } = req.params;

        const result = await pool.query(`
            SELECT 
                cps.*,
                j.title as job_title,
                j.id as job_id
            FROM candidate_pipeline_stages cps
            LEFT JOIN jobs_enhanced j ON cps.job_id = j.id
            WHERE cps.candidate_id = $1
            ORDER BY cps.updated_at DESC
        `, [candidateId]);

        res.json({ success: true, stages: result.rows });
    } catch (error) {
        console.error('Error fetching candidate pipeline stages:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ── GET /analytics/:jobId — Interview Analytics metrics ──────────────────────
// MUST be before /:jobId/:candidateId to avoid route collision
router.get('/analytics/:jobId', authenticateToken, async (req, res) => {
    try {
        const { jobId } = req.params;
        const jid = parseInt(jobId);
        if (isNaN(jid)) return res.status(400).json({ success: false, error: 'Invalid jobId' });

        const [totalRes, stageRes, historyRes, selectedRes, rejectedRes, avgDaysRes, stageAvgDaysRes] = await Promise.all([
            // Total applicants from job_applications
            pool.query(
                `SELECT COUNT(*) as total FROM job_applications WHERE job_id = $1`,
                [jid]
            ),
            // Current stage distribution
            pool.query(
                `SELECT current_stage as stage, COUNT(*) as count
                 FROM candidate_pipeline_stages
                 WHERE job_id = $1
                 GROUP BY current_stage`,
                [jid]
            ),
            // How many candidates passed through each stage (have a history entry toStage = that stage)
            pool.query(
                `SELECT elem->>'toStage' as stage, COUNT(DISTINCT cps.candidate_id) as passed_through
                 FROM candidate_pipeline_stages cps
                 CROSS JOIN LATERAL jsonb_array_elements(
                   CASE WHEN cps.stage_history IS NOT NULL AND jsonb_typeof(cps.stage_history) = 'array'
                        THEN cps.stage_history ELSE '[]'::jsonb END
                 ) AS elem
                 WHERE cps.job_id = $1
                   AND elem->>'toStage' IS NOT NULL
                 GROUP BY elem->>'toStage'`,
                [jid]
            ),
            // Final selections: Selected or Joined
            pool.query(
                `SELECT COUNT(*) as count FROM candidate_pipeline_stages
                 WHERE job_id = $1 AND current_stage IN ('Selected','Joined')`,
                [jid]
            ),
            // Terminal rejections
            pool.query(
                `SELECT COUNT(*) as count FROM candidate_pipeline_stages
                 WHERE job_id = $1 AND current_stage IN ('Rejected','Dropped','No Show')`,
                [jid]
            ),
            // Overall avg days from application to last update (for selected/joined candidates)
            pool.query(
                `SELECT ROUND(AVG(EXTRACT(EPOCH FROM (cps.updated_at - ja.applied_at)) / 86400))::int as avg_days
                 FROM candidate_pipeline_stages cps
                 JOIN job_applications ja
                   ON ja.job_id = cps.job_id AND ja.candidate_id = cps.candidate_id
                 WHERE cps.job_id = $1
                   AND cps.current_stage IN ('Selected','Joined')`,
                [jid]
            ),
            // Per-stage avg days: time between entering a stage and leaving it, derived from consecutive history entries
            pool.query(
                `SELECT
                   curr_elem->>'toStage' as stage,
                   ROUND(AVG(
                     EXTRACT(EPOCH FROM (
                       (next_elem->>'timestamp')::timestamptz - (curr_elem->>'timestamp')::timestamptz
                     )) / 86400
                   ))::int as avg_days_in_stage
                 FROM candidate_pipeline_stages cps
                 CROSS JOIN LATERAL (
                   SELECT
                     sh_arr.elem as curr_elem,
                     LEAD(sh_arr.elem) OVER (ORDER BY sh_arr.idx) as next_elem
                   FROM jsonb_array_elements(
                     CASE WHEN cps.stage_history IS NOT NULL AND jsonb_typeof(cps.stage_history) = 'array'
                          THEN cps.stage_history ELSE '[]'::jsonb END
                   ) WITH ORDINALITY AS sh_arr(elem, idx)
                 ) AS pairs
                 WHERE cps.job_id = $1
                   AND curr_elem->>'toStage' IS NOT NULL
                   AND next_elem IS NOT NULL
                   AND (curr_elem->>'timestamp') IS NOT NULL
                   AND (next_elem->>'timestamp') IS NOT NULL
                   AND (curr_elem->>'timestamp')::timestamptz < (next_elem->>'timestamp')::timestamptz
                 GROUP BY curr_elem->>'toStage'`,
                [jid]
            ),
        ]);

        const total = parseInt(totalRes.rows[0]?.total) || 0;
        const finalSelections = parseInt(selectedRes.rows[0]?.count) || 0;
        const rejected = parseInt(rejectedRes.rows[0]?.count) || 0;
        const avgDaysToHire = parseInt(avgDaysRes.rows[0]?.avg_days) || 0;

        const stageCountMap = {};
        stageRes.rows.forEach((r) => {
            if (r.stage) stageCountMap[r.stage] = parseInt(r.count) || 0;
        });

        const passedThroughMap = {};
        historyRes.rows.forEach((r) => {
            if (r.stage) passedThroughMap[r.stage] = parseInt(r.passed_through) || 0;
        });

        const stageAvgDaysMap = {};
        stageAvgDaysRes.rows.forEach((r) => {
            if (r.stage) stageAvgDaysMap[r.stage] = parseInt(r.avg_days_in_stage) || 0;
        });

        res.json({
            success: true,
            analytics: {
                total,
                finalSelections,
                rejected,
                conversionRate: total > 0 ? parseFloat(((finalSelections / total) * 100).toFixed(1)) : 0,
                avgDaysToHire,
                stageCounts: stageCountMap,
                passedThrough: passedThroughMap,
                stageAvgDays: stageAvgDaysMap,
            }
        });
    } catch (error) {
        console.error('[analytics] Error:', error.message, error.stack);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ── GET /activity/:jobId — Recent pipeline activity from stage_history ────────
// MUST be before /:jobId/:candidateId to avoid route collision
router.get('/activity/:jobId', authenticateToken, async (req, res) => {
    try {
        const { jobId } = req.params;
        const limit = parseInt(req.query.limit) || 30;

        const result = await pool.query(`
            SELECT
                cps.candidate_id,
                COALESCE(c.full_name, cps.candidate_id) as candidate_name,
                cps.job_id,
                j.title as job_title,
                elem->>'fromStage'  as from_stage,
                elem->>'toStage'    as to_stage,
                elem->>'changedBy'  as changed_by,
                elem->>'timestamp'  as moved_at,
                elem->>'reason'     as reason
            FROM candidate_pipeline_stages cps
            LEFT JOIN candidates c ON c.candidate_id = cps.candidate_id
            LEFT JOIN jobs_enhanced j ON j.id = cps.job_id,
            jsonb_array_elements(cps.stage_history) as elem
            WHERE cps.job_id = $1
              AND cps.stage_history IS NOT NULL
              AND jsonb_typeof(cps.stage_history) = 'array'
              AND elem->>'toStage' IS NOT NULL
              AND elem->>'toStage' != 'Applied'
            ORDER BY (elem->>'timestamp') DESC
            LIMIT $2
        `, [parseInt(jobId), limit]);

        res.json({ success: true, activity: result.rows });
    } catch (error) {
        console.error('[activity] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get pipeline stage for a candidate on a specific job
router.get('/:jobId/:candidateId', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId } = req.params;

        const result = await pool.query(
            `SELECT * FROM candidate_pipeline_stages WHERE job_id = $1 AND candidate_id = $2`,
            [jobId, candidateId]
        );

        if (result.rows.length === 0) {
            return res.json({
                success: true,
                stage: 'Applied',
                stage_history: [],
                exists: false
            });
        }

        res.json({
            success: true,
            ...result.rows[0],
            exists: true
        });
    } catch (error) {
        console.error('Error fetching pipeline stage:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get all candidates with their pipeline stages for a specific job
router.get('/:jobId', authenticateToken, async (req, res) => {
    try {
        const { jobId } = req.params;

        const result = await pool.query(`
            SELECT
                cps.*,
                c.full_name as candidate_name,
                c.email,
                c.phone_number as phone,
                c.experience_years,
                c.current_company,
                c.notice_period,
                c.expected_ctc,
                c.current_ctc,
                c.location as candidate_location,
                ja.applied_at,
                ja.application_id
            FROM candidate_pipeline_stages cps
            JOIN candidates c ON cps.candidate_id = c.candidate_id
            LEFT JOIN job_applications ja ON ja.job_id = cps.job_id AND ja.candidate_id = cps.candidate_id
            WHERE cps.job_id = $1
            ORDER BY cps.updated_at DESC
        `, [jobId]);

        res.json({ success: true, stages: result.rows });
    } catch (error) {
        console.error('Error fetching job pipeline stages:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update candidate pipeline stage for a specific job
router.post('/update', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId, newStage, reason, updatedBy, assignmentScore, assignees } = req.body;

        if (!jobId || !candidateId || !newStage) {
            return res.status(400).json({ success: false, error: 'jobId, candidateId, and newStage are required' });
        }

        // ── Interview stage permission check ──────────────────────────────────
        // Stages that require the caller to be either superadmin/admin/recruiter
        // OR explicitly assigned as that stage's interviewer in team_assignments
        const INTERVIEW_STAGES = {
            'L1 Technical': 'l1_technical_interviewer',
            'L2 Technical': 'l2_technical_interviewer',
            'L3 Technical': 'l3_technical_interviewer',
            'L4 Technical': 'l4_technical_interviewer',
        };

        const requiredResponsibility = INTERVIEW_STAGES[newStage];
        if (requiredResponsibility) {
            const callerRole = (req.user?.role || '').toLowerCase();
            const callerId = req.user?.id;

            // Superadmin, admin, recruiter always allowed
            const privilegedRoles = ['superadmin', 'admin', 'recruiter'];
            if (!privilegedRoles.includes(callerRole)) {
                // Check if this user is assigned as interviewer for this stage on this job
                const jobRes = await pool.query(
                    `SELECT team_assignments FROM jobs_enhanced WHERE id = $1`,
                    [parseInt(jobId)]
                );
                const teamAssignments = jobRes.rows[0]?.team_assignments || {};

                // team_assignments is { [userId]: string[] }
                // Check if callerId has the required responsibility
                const callerResponsibilities = teamAssignments[String(callerId)] || [];
                const isAssignedInterviewer = callerResponsibilities.includes(requiredResponsibility);

                if (!isAssignedInterviewer) {
                    return res.status(403).json({
                        success: false,
                        error: `Only admins, recruiters, or the assigned ${newStage} interviewer can move candidates to this stage.`
                    });
                }
            }
        }

        // Get existing record
        const existing = await pool.query(
            `SELECT * FROM candidate_pipeline_stages WHERE job_id = $1 AND candidate_id = $2`,
            [jobId, candidateId]
        );

        const historyEntry = {
            fromStage: existing.rows[0]?.current_stage || 'Applied',
            toStage: newStage,
            timestamp: new Date().toISOString(),
            changedBy: updatedBy || 'Admin',
            reason: reason || '',
            ...(assignmentScore !== undefined && assignmentScore !== null && assignmentScore !== '' && { assignmentScore: Number(assignmentScore) }),
            ...(assignees && Array.isArray(assignees) && assignees.length > 0 && { assignees }),
        };

        if (existing.rows.length === 0) {
            // Create new record
            const initHistory = [
                { fromStage: 'Applied', toStage: 'Applied', timestamp: new Date().toISOString(), changedBy: 'System', reason: 'Application submitted' },
                historyEntry
            ];
            await pool.query(
                `INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at, updated_by)
                 VALUES ($1, $2, $3, $4::jsonb, NOW(), $5)`,
                [jobId, candidateId, newStage, JSON.stringify(initHistory), updatedBy || 'Admin']
            );
        } else {
            // Update existing record
            const currentHistory = existing.rows[0].stage_history || [];
            const updatedHistory = [...currentHistory, historyEntry];
            await pool.query(
                `UPDATE candidate_pipeline_stages 
                 SET current_stage = $1, stage_history = $2::jsonb, updated_at = NOW(), updated_by = $3
                 WHERE job_id = $4 AND candidate_id = $5`,
                [newStage, JSON.stringify(updatedHistory), updatedBy || 'Admin', jobId, candidateId]
            );
        }

        res.json({ success: true, stage: newStage, message: 'Stage updated successfully' });
    } catch (error) {
        console.error('Error updating pipeline stage:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Initialize pipeline stage for a newly applied candidate
router.post('/init', async (req, res) => {
    try {
        const { jobId, candidateId } = req.body;

        if (!jobId || !candidateId) {
            return res.status(400).json({ success: false, error: 'jobId and candidateId are required' });
        }

        await pool.query(`
            INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at)
            VALUES ($1, $2, 'Applied', $3::jsonb, NOW())
            ON CONFLICT (job_id, candidate_id) DO NOTHING
        `, [jobId, candidateId, JSON.stringify([{
            fromStage: 'Applied',
            toStage: 'Applied',
            timestamp: new Date().toISOString(),
            changedBy: 'System',
            reason: 'Application submitted'
        }])]);

        res.json({ success: true, stage: 'Applied' });
    } catch (error) {
        console.error('Error initializing pipeline stage:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ── POST /hm-decision — Store HM Review decision without moving stage ─────────
router.post('/hm-decision', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId, decision, notes, reviewedBy } = req.body;

        if (!jobId || !candidateId || !decision) {
            return res.status(400).json({ success: false, error: 'jobId, candidateId, and decision are required' });
        }

        const existing = await pool.query(
            `SELECT * FROM candidate_pipeline_stages WHERE job_id = $1 AND candidate_id = $2`,
            [jobId, candidateId]
        );

        const hmEntry = {
            fromStage: 'HM Review',
            toStage: 'HM Review',
            timestamp: new Date().toISOString(),
            changedBy: reviewedBy || 'Hiring Manager',
            reason: notes || `${decision} by Hiring Manager`,
            hmDecision: decision,
            hmNotes: notes || '',
            type: 'hm_decision'
        };

        if (existing.rows.length === 0) {
            const initHistory = [
                { fromStage: 'Applied', toStage: 'Applied', timestamp: new Date().toISOString(), changedBy: 'System', reason: 'Application submitted' },
                hmEntry
            ];
            await pool.query(
                `INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at, updated_by)
                 VALUES ($1, $2, 'HM Review', $3::jsonb, NOW(), $4)`,
                [jobId, candidateId, JSON.stringify(initHistory), reviewedBy || 'Hiring Manager']
            );
        } else {
            const currentHistory = existing.rows[0].stage_history || [];
            const filteredHistory = currentHistory.filter((e) => e.type !== 'hm_decision');
            const updatedHistory = [...filteredHistory, hmEntry];
            await pool.query(
                `UPDATE candidate_pipeline_stages
                 SET stage_history = $1::jsonb, updated_at = NOW(), updated_by = $2
                 WHERE job_id = $3 AND candidate_id = $4`,
                [JSON.stringify(updatedHistory), reviewedBy || 'Hiring Manager', jobId, candidateId]
            );
        }

        res.json({ success: true, message: 'HM decision recorded', decision });
    } catch (error) {
        console.error('[hm-decision] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;
