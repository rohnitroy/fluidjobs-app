const express = require('express');
const pool = require('../config/database');
const { restrictedMoveError } = require('../utils/candidateRestriction');
const { authenticateToken, requireRole } = require('../middleware/auth');

const canAssignRecruiter = requireRole('admin', 'superadmin', 'recruiter');
const { emit } = require('../services/realtimeService');
const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS - Access Control & Recruiter Management
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Check if user can act on a candidate
 * Rules:
 * 1. Sales role: NEVER
 * 2. No recruiter assigned: NOBODY can move (must assign recruiter first)
 * 3. Applied stage: only the assigned recruiter
 * 4. Active stages (Screening → Management Round): assigned recruiter OR stage assignees from candidate_stage_user_assignments
 * 5. Terminal stages (Selected, Joined, Rejected, Dropped, No Show, On Hold): only recruiter (status actions)
 * NOTE: SuperAdmin and Admin are NOT exempt — they must be the recruiter or a stage assignee
 */
async function canUserActOnCandidate(userId, candidateId, jobId, currentStage) {
    try {
        const TERMINAL_STAGES = ['Selected', 'Joined', 'Rejected', 'Dropped', 'No Show', 'On Hold'];
        const ACTIVE_STAGES = ['Screening', 'CV Shortlist', 'HM Review', 'Assignment', 'Assignment Result',
            'L1 Technical', 'L2 Technical', 'L3 Technical', 'L4 Technical', 'HR Round', 'Management Round'];

        // 1. Check if user is the assigned recruiter (full access to all stages)
        const recruiterCheck = await pool.query(
            `SELECT recruiter_id FROM candidate_recruiter_history 
             WHERE candidate_id = $1 AND job_id = $2 
             ORDER BY assigned_at DESC LIMIT 1`,
            [candidateId, jobId]
        );

        const assignedRecruiterId = recruiterCheck.rows[0]?.recruiter_id;

        // No recruiter assigned — nobody can move
        if (!assignedRecruiterId) {
            return { canAct: false, reason: 'no_recruiter', message: 'No recruiter assigned. Please assign a recruiter first.' };
        }

        // User is the assigned recruiter — full access
        if (String(assignedRecruiterId) === String(userId)) {
            return { canAct: true, reason: 'assigned_recruiter' };
        }

        // Applied stage — only recruiter can move
        if (currentStage === 'Applied') {
            return { canAct: false, reason: 'not_recruiter', message: 'Only the assigned recruiter can move candidates from the Applied stage.' };
        }

        // Active stages — check candidate_stage_user_assignments for this stage
        if (ACTIVE_STAGES.includes(currentStage)) {
            const stageAssignmentCheck = await pool.query(
                `SELECT assigned_user_ids FROM candidate_stage_user_assignments
                 WHERE candidate_id = $1 AND job_id = $2 AND stage_name = $3 AND is_active = TRUE
                 ORDER BY assigned_at DESC LIMIT 1`,
                [candidateId, jobId, currentStage]
            );

            if (stageAssignmentCheck.rows.length > 0) {
                const assignedIds = stageAssignmentCheck.rows[0].assigned_user_ids || [];
                if (assignedIds.map(String).includes(String(userId))) {
                    return { canAct: true, reason: 'stage_assignee' };
                }
                // Stage has assignees but user is not one of them
                return { canAct: false, reason: 'not_stage_assignee', message: 'You are not assigned to this stage for this candidate.' };
            }

            // No stage assignees set — only recruiter can move (already checked above)
            return { canAct: false, reason: 'not_recruiter', message: 'Only the assigned recruiter can move this candidate.' };
        }

        // Terminal stages — only recruiter (already checked above)
        return { canAct: false, reason: 'not_recruiter', message: 'Only the assigned recruiter can perform actions on this candidate.' };

    } catch (error) {
        console.error('[canUserActOnCandidate] Error:', error);
        return { canAct: false, reason: 'error' };
    }
}

/**
 * Get current recruiter for a candidate
 */
async function getCurrentRecruiter(candidateId, jobId) {
    try {
        const result = await pool.query(
            `SELECT recruiter_id, recruiter_name, assignment_method 
             FROM candidate_recruiter_history 
             WHERE candidate_id = $1 AND job_id = $2 
             ORDER BY assigned_at DESC LIMIT 1`,
            [candidateId, jobId]
        );
        return result.rows[0] || null;
    } catch (error) {
        console.error('[getCurrentRecruiter] Error:', error);
        return null;
    }
}

/**
 * Assign or change recruiter for a candidate
 */
async function assignRecruiter(candidateId, jobId, recruiterId, recruiterName, recruiterRole, assignmentMethod, assignedByUserId, assignedByName, currentStage) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Get previous recruiter
        const prevRecruiter = await getCurrentRecruiter(candidateId, jobId);
        
        console.log('[assignRecruiter] Assigning:', { candidateId, jobId, recruiterId, recruiterName, hadPrevious: !!prevRecruiter });
        
        // Verify candidate exists
        const candidateCheck = await client.query(
            `SELECT candidate_id FROM candidates WHERE candidate_id = $1`,
            [candidateId]
        );
        
        if (candidateCheck.rows.length === 0) {
            console.error('[assignRecruiter] ERROR: Candidate not found in candidates table:', candidateId);
            throw new Error(`Candidate ${candidateId} not found in database`);
        }
        
        // Insert into recruiter history
        const insertResult = await client.query(
            `INSERT INTO candidate_recruiter_history 
             (candidate_id, job_id, recruiter_id, recruiter_name, recruiter_role, 
              assignment_method, assigned_by_user_id, assigned_by_name, 
              previous_recruiter_id, previous_recruiter_name, is_change, stage_at_assignment)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING id`,
            [
                candidateId, jobId, recruiterId, recruiterName, recruiterRole,
                assignmentMethod, assignedByUserId, assignedByName,
                prevRecruiter?.recruiter_id || null, prevRecruiter?.recruiter_name || null,
                !!prevRecruiter, currentStage
            ]
        );
        
        console.log('[assignRecruiter] Insert successful, ID:', insertResult.rows[0].id);

        // Update or insert into job_candidate_assignments (this is what the frontend reads)
        await client.query(
            `INSERT INTO job_candidate_assignments (job_id, candidate_id, assigned_recruiter_id, assigned_at)
             VALUES ($1, $2, $3, NOW())
             ON CONFLICT (job_id, candidate_id) 
             DO UPDATE SET assigned_recruiter_id = $3, assigned_at = NOW()`,
            [jobId, candidateId, recruiterId]
        );
        
        console.log('[assignRecruiter] Updated job_candidate_assignments');

        await client.query('COMMIT');
        
        console.log('[assignRecruiter] Committed successfully');
        
        // Verify the assignment was saved
        const verification = await getCurrentRecruiter(candidateId, jobId);
        console.log('[assignRecruiter] Verification:', { found: !!verification, recruiterId: verification?.recruiter_id });
        
        if (!verification) {
            console.error('[assignRecruiter] CRITICAL: Assignment committed but verification failed!');
        }
        
        return { success: true, previousRecruiter: prevRecruiter };
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('[assignRecruiter] Error:', error.message);
        console.error('[assignRecruiter] Stack:', error.stack);
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Track stage user assignments
 */
async function trackStageUserAssignment(candidateId, jobId, stageName, assignedUserIds, assignedUserNames, assignedByUserId, assignedByName) {
    try {
        // Deactivate previous assignments for this stage
        await pool.query(
            `UPDATE candidate_stage_user_assignments 
             SET is_active = FALSE, stage_exited_at = NOW()
             WHERE candidate_id = $1 AND job_id = $2 AND stage_name = $3 AND is_active = TRUE`,
            [candidateId, jobId, stageName]
        );

        // Insert new assignment
        if (assignedUserIds && assignedUserIds.length > 0) {
            await pool.query(
                `INSERT INTO candidate_stage_user_assignments 
                 (candidate_id, job_id, stage_name, assigned_user_ids, assigned_user_names,
                  assigned_by_user_id, assigned_by_name, stage_entered_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
                [candidateId, jobId, stageName, assignedUserIds, assignedUserNames,
                 assignedByUserId, assignedByName]
            );
        }

        return { success: true };
    } catch (error) {
        console.error('[trackStageUserAssignment] Error:', error);
        throw error;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// RECRUITER MANAGEMENT ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════

// Assign recruiter to a candidate
router.post('/assign-recruiter', authenticateToken, canAssignRecruiter, async (req, res) => {
    try {
        const { jobId, candidateId, recruiterId, recruiterName, recruiterRole, assignmentMethod } = req.body;
        
        console.log('[assign-recruiter] Request:', { jobId, candidateId, recruiterId, recruiterName, recruiterRole, assignmentMethod });
        
        if (!jobId || !candidateId || !recruiterId) {
            return res.status(400).json({ 
                success: false, 
                error: 'jobId, candidateId, and recruiterId are required' 
            });
        }

        // Get current stage
        const stageRes = await pool.query(
            `SELECT current_stage FROM candidate_pipeline_stages WHERE job_id = $1 AND candidate_id = $2`,
            [jobId, candidateId]
        );
        const currentStage = stageRes.rows[0]?.current_stage || 'Applied';
        
        console.log('[assign-recruiter] Current stage:', currentStage);

        // Assign recruiter
        const result = await assignRecruiter(
            candidateId, jobId, recruiterId, recruiterName, recruiterRole,
            assignmentMethod || 'admin',
            req.user?.id, req.user?.name || req.user?.full_name,
            currentStage
        );
        
        console.log('[assign-recruiter] Assignment successful:', { 
            candidateId, 
            recruiterId, 
            hadPreviousRecruiter: !!result.previousRecruiter 
        });

        res.json({ 
            success: true, 
            message: 'Recruiter assigned successfully',
            previousRecruiter: result.previousRecruiter
        });
    } catch (error) {
        console.error('[assign-recruiter] Error:', error.message);
        console.error('[assign-recruiter] Stack:', error.stack);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get recruiter for a candidate
router.get('/recruiter/:jobId/:candidateId', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId } = req.params;
        const recruiter = await getCurrentRecruiter(candidateId, jobId);
        
        res.json({ success: true, recruiter });
    } catch (error) {
        console.error('[get-recruiter] Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get recruiter history for a candidate
router.get('/recruiter-history/:jobId/:candidateId', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId } = req.params;
        
        const result = await pool.query(
            `SELECT * FROM candidate_recruiter_history 
             WHERE candidate_id = $1 AND job_id = $2 
             ORDER BY assigned_at DESC`,
            [candidateId, jobId]
        );
        
        res.json({ success: true, history: result.rows });
    } catch (error) {
        console.error('[recruiter-history] Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get stage user assignments for a candidate
router.get('/stage-assignments/:jobId/:candidateId', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId } = req.params;
        
        const result = await pool.query(
            `SELECT * FROM candidate_stage_user_assignments 
             WHERE candidate_id = $1 AND job_id = $2 
             ORDER BY assigned_at DESC`,
            [candidateId, jobId]
        );
        
        res.json({ success: true, assignments: result.rows });
    } catch (error) {
        console.error('[stage-assignments] Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Check if user can act on candidate
router.post('/check-access', authenticateToken, async (req, res) => {
    try {
        const { jobId, candidateId, currentStage } = req.body;
        const userId = req.user?.id;
        
        if (!userId || !jobId || !candidateId) {
            return res.status(400).json({ 
                success: false, 
                error: 'Missing required parameters' 
            });
        }

        const accessCheck = await canUserActOnCandidate(userId, candidateId, jobId, currentStage);
        
        res.json({ success: true, ...accessCheck });    } catch (error) {
        console.error('[check-access] Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ═══════════════════════════════════════════════════════════════════════════
// EXISTING ENDPOINTS (Enhanced with Access Control)
// ═══════════════════════════════════════════════════════════════════════════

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
        const jobId = parseInt(req.params.jobId);
        if (isNaN(jobId)) {
            return res.status(400).json({ success: false, error: 'Invalid jobId' });
        }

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
                c.linkedin_url,
                COALESCE(c.resume_link, ja.resume_path) as resume_link,
                ja.applied_at,
                ja.application_id,
                ja.resume_path,
                COALESCE(ja.resume_score, 0) as resume_score,
                ja.extracted_skills,
                ja.matched_skills,
                ja.missing_skills,
                ja.ai_summary,
                -- Latest stage user assignment for current stage
                (SELECT csua.assigned_user_names
                 FROM candidate_stage_user_assignments csua
                 WHERE csua.candidate_id = cps.candidate_id
                   AND csua.job_id = cps.job_id
                   AND csua.stage_name = cps.current_stage
                   AND csua.is_active = TRUE
                 ORDER BY csua.stage_entered_at DESC
                 LIMIT 1) as stage_assigned_user_names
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
        const { 
            jobId, candidateId, newStage, reason, updatedBy, 
            assignmentScore, assignees, 
            newRecruiterId, newRecruiterName, newRecruiterRole, recruiterAssignmentMethod 
        } = req.body;
        
        console.log('[update] Request:', { 
            jobId, candidateId, newStage, 
            hasRecruiterInfo: !!newRecruiterId,
            newRecruiterId, newRecruiterName 
        });

        if (!jobId || !candidateId || !newStage) {
            return res.status(400).json({ success: false, error: 'jobId, candidateId, and newStage are required' });
        }

        const userId = req.user?.id;
        const userRole = (req.user?.role || '').toLowerCase();
        
        console.log('[update] User:', { userId, userRole });

        // Get existing record
        const existing = await pool.query(
            `SELECT * FROM candidate_pipeline_stages WHERE job_id = $1 AND candidate_id = $2`,
            [jobId, candidateId]
        );

        const currentStage = existing.rows[0]?.current_stage || 'Applied';
        
        console.log('[update] Current stage:', currentStage);

        // ═══════════════════════════════════════════════════════════════════════
        // ACCESS CONTROL CHECK — applies to ALL roles including SuperAdmin/Admin
        // ═══════════════════════════════════════════════════════════════════════
        
        // Sales role has NO access
        if (userRole === 'sales') {
            return res.status(403).json({
                success: false,
                error: 'Sales role does not have permission to move candidates.'
            });
        }

        // Check access for all roles
        const accessCheck = await canUserActOnCandidate(userId, candidateId, jobId, currentStage);
        
        if (!accessCheck.canAct) {
            return res.status(403).json({
                success: false,
                error: accessCheck.message || 'You do not have permission to move this candidate.',
                reason: accessCheck.reason
            });
        }

        const restricted = newStage !== currentStage && await restrictedMoveError(candidateId, newStage);
        if (restricted) {
            return res.status(403).json({ success: false, error: restricted, reason: 'restricted' });
        }

        // ═══════════════════════════════════════════════════════════════════════
        // RECRUITER ASSIGNMENT (Do this FIRST before validation)
        // ═══════════════════════════════════════════════════════════════════════
        
        let recruiterInfo = null;
        if (newRecruiterId) {
            const assignmentResult = await assignRecruiter(
                candidateId, jobId, newRecruiterId, newRecruiterName, newRecruiterRole,
                recruiterAssignmentMethod || 'admin',
                userId, updatedBy || req.user?.name || req.user?.full_name,
                currentStage // Use current stage, not new stage
            );
            recruiterInfo = {
                recruiterId: newRecruiterId,
                recruiterName: newRecruiterName,
                assignmentMethod: recruiterAssignmentMethod || 'admin',
                isChange: !!assignmentResult.previousRecruiter
            };
        }

        // ═══════════════════════════════════════════════════════════════════════
        // PREVENT MOVING FROM APPLIED WITHOUT RECRUITER
        // ═══════════════════════════════════════════════════════════════════════
        
        if (currentStage === 'Applied' && newStage !== 'Applied') {
            const currentRecruiter = await getCurrentRecruiter(candidateId, jobId);
            
            // If no recruiter assigned (even after trying to assign above), block the move
            if (!currentRecruiter) {
                console.error('[update] Recruiter check failed:', {
                    candidateId,
                    jobId,
                    currentStage,
                    newStage,
                    newRecruiterId,
                    recruiterInfoAssigned: !!recruiterInfo
                });
                return res.status(400).json({
                    success: false,
                    error: 'Cannot move candidate from Applied stage without assigning a recruiter first.',
                    debug: {
                        candidateId,
                        jobId,
                        attemptedRecruiterAssignment: !!newRecruiterId,
                        recruiterAssignmentSuccess: !!recruiterInfo
                    }
                });
            }
        }

        // Get current recruiter for history entry
        const currentRecruiter = await getCurrentRecruiter(candidateId, jobId);

        // ═══════════════════════════════════════════════════════════════════════
        // STAGE USER ASSIGNMENT TRACKING
        // ═══════════════════════════════════════════════════════════════════════
        
        if (assignees && Array.isArray(assignees) && assignees.length > 0) {
            // assignees can be either:
            // 1. Array of strings (names) - legacy format
            // 2. Array of objects with id and name - new format
            // 3. Array of numbers (IDs) - direct format
            
            let assignedUserIds = [];
            let assignedUserNames = [];
            
            assignees.forEach(assignee => {
                if (typeof assignee === 'object' && assignee.id && assignee.name) {
                    // New format: { id, name }
                    assignedUserIds.push(assignee.id);
                    assignedUserNames.push(assignee.name);
                } else if (typeof assignee === 'number') {
                    // Direct ID format
                    assignedUserIds.push(assignee);
                    assignedUserNames.push(`User ${assignee}`);
                } else if (typeof assignee === 'string') {
                    // Legacy format: just names - try to look up user ID
                    // For now, skip tracking if we only have names
                    console.warn('[update] Received assignee name without ID:', assignee);
                    assignedUserNames.push(assignee);
                }
            });
            
            // Only track if we have valid user IDs
            if (assignedUserIds.length > 0) {
                try {
                    await trackStageUserAssignment(
                        candidateId, jobId, newStage,
                        assignedUserIds, assignedUserNames,
                        userId, updatedBy || req.user?.name || req.user?.full_name
                    );
                } catch (trackError) {
                    console.error('[update] Error tracking stage user assignment:', trackError.message);
                    // Don't fail the whole request if tracking fails
                }
            }
        }

        // ═══════════════════════════════════════════════════════════════════════
        // BUILD HISTORY ENTRY
        // ═══════════════════════════════════════════════════════════════════════
        
        // Extract assignee names for history
        let assigneeNamesForHistory = null;
        if (assignees && Array.isArray(assignees) && assignees.length > 0) {
            assigneeNamesForHistory = assignees.map(a => {
                if (typeof a === 'object' && a.name) return a.name;
                if (typeof a === 'string') return a;
                return `User ${a}`;
            });
            console.log('[update] Assignees for history:', assigneeNamesForHistory);
        }
        
        const historyEntry = {
            fromStage: currentStage,
            toStage: newStage,
            timestamp: new Date().toISOString(),
            changedBy: updatedBy || 'Admin',
            reason: reason || '',
            ...(assignmentScore !== undefined && assignmentScore !== null && assignmentScore !== '' && { 
                assignmentScore: Number(assignmentScore) 
            }),
            ...(assigneeNamesForHistory && assigneeNamesForHistory.length > 0 && { 
                assignees: assigneeNamesForHistory 
            }),
            ...(currentRecruiter && {
                recruiterId: currentRecruiter.recruiter_id,
                recruiterName: currentRecruiter.recruiter_name,
                recruiterAssignmentMethod: currentRecruiter.assignment_method
            }),
            ...(recruiterInfo && recruiterInfo.isChange && {
                recruiterChanged: true,
                newRecruiterId: recruiterInfo.recruiterId,
                newRecruiterName: recruiterInfo.recruiterName
            })
        };
        
        console.log('[update] History entry:', JSON.stringify(historyEntry, null, 2));

        // ═══════════════════════════════════════════════════════════════════════
        // UPDATE DATABASE
        // ═══════════════════════════════════════════════════════════════════════
        
        if (existing.rows.length === 0) {
            // Create new record
            const initHistory = [
                { 
                    fromStage: 'Applied', 
                    toStage: 'Applied', 
                    timestamp: new Date().toISOString(), 
                    changedBy: 'System', 
                    reason: 'Application submitted' 
                },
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

        // Resolve accountId for RBAC broadcast
        try {
            const jobRow = await pool.query('SELECT account_id FROM jobs_enhanced WHERE id = $1', [jobId]);
            const accountId = jobRow.rows[0]?.account_id || null;
            emit('candidate_stage_moved', { accountId, jobId, candidateId, newStage, updatedBy });
        } catch (_) {}

        res.json({ 
            success: true, 
            stage: newStage, 
            message: 'Stage updated successfully',
            recruiterAssigned: !!recruiterInfo,
            recruiterChanged: recruiterInfo?.isChange || false
        });
    } catch (error) {
        console.error('Error updating pipeline stage:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Initialize pipeline stage for a newly applied candidate
router.post('/init', canAssignRecruiter, async (req, res) => {
    try {
        const { jobId, candidateId, recruiterId, recruiterName, recruiterRole, assignmentMethod } = req.body;

        if (!jobId || !candidateId) {
            return res.status(400).json({ success: false, error: 'jobId and candidateId are required' });
        }

        // Insert pipeline stage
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

        // If recruiter info provided, assign recruiter
        if (recruiterId && recruiterName) {
            try {
                await assignRecruiter(
                    candidateId, jobId, recruiterId, recruiterName, recruiterRole || 'Recruiter',
                    assignmentMethod || 'system',
                    null, 'System',
                    'Applied'
                );
            } catch (error) {
                console.error('[init] Error assigning recruiter:', error);
                // Don't fail the init if recruiter assignment fails
            }
        }

        res.json({ success: true, stage: 'Applied', recruiterAssigned: !!recruiterId });
    } catch (error) {
        console.error('Error initializing pipeline stage:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ── POST /hm-decision — Store HM Review decision without moving stage ─────────
router.post('/hm-decision', authenticateToken, requireRole('admin', 'superadmin', 'hr', 'recruiter'), async (req, res) => {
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
