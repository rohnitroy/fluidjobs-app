const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const gmailService = require('../services/gmailService');
const calendarService = require('../services/calendarService');
const googleOAuthService = require('../services/googleOAuthService');
const { buildAssessmentInvitationHtml, buildInterviewInvitationHtml } = require('../utils/emailTemplates');
const { emit } = require('../services/realtimeService');
const { isRestricted } = require('../utils/candidateRestriction');

/**
 * POST /api/interviews/schedule
 * Schedule a new interview
 */
router.post('/schedule', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    const {
      candidateId,
      candidateName,
      candidateEmail,
      jobId,
      jobTitle,
      interviewStage,
      interviewerEmail,
      interviewerName,
      startDateTime,
      endDateTime,
      duration,
      meetingTitle,
      additionalNotes,
      sendCalendarInvite,
      createMeetLink
    } = req.body;

    // Validate required fields
    if (!candidateId || !candidateEmail || !jobId || !interviewStage || !startDateTime || !endDateTime) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (await isRestricted(candidateId, candidateEmail)) {
      return res.status(403).json({ error: 'This candidate is restricted and cannot be scheduled for an interview. Remove the restriction first.' });
    }

    // Check if user has connected Google account
    const hasGoogleAccount = await googleOAuthService.hasConnectedAccount(userId);
    if (!hasGoogleAccount) {
      return res.status(400).json({ 
        error: 'Please connect your Google account in settings to schedule interviews' 
      });
    }

    console.log(`📅 Scheduling interview for candidate ${candidateId} (${candidateName})`);

    let calendarEventId = null;
    let meetLink = null;

    // Create calendar event if requested
    if (sendCalendarInvite) {
      const attendees = [candidateEmail];
      if (interviewerEmail && interviewerEmail !== candidateEmail) {
        attendees.push(interviewerEmail);
      }

      // Get organizer's own email to exclude from attendees (avoids bounce-back)
      const authClient = await require('../services/googleOAuthService').getAuthenticatedClient(userId);
      const organizerEmail = authClient?.email;

      const filteredAttendees = attendees.filter(e => e !== organizerEmail);

      const eventResult = await calendarService.createEvent(userId, {
        summary: meetingTitle || `${interviewStage} - ${candidateName}`,
        description: `
Interview Details:
- Candidate: ${candidateName} (${candidateEmail})
- Position: ${jobTitle}
- Stage: ${interviewStage}
- Interviewer: ${interviewerName || 'TBD'}

${additionalNotes ? `\nAdditional Notes:\n${additionalNotes}` : ''}
        `.trim(),
        startDateTime,
        endDateTime,
        attendees: filteredAttendees,
        sendNotifications: true
      });

      if (eventResult.success) {
        calendarEventId = eventResult.eventId;
        meetLink = eventResult.meetLink;
        console.log(`✅ Calendar event created: ${calendarEventId}`);
        if (meetLink) {
          console.log(`🎥 Meet link: ${meetLink}`);
        }
      } else {
        console.error('❌ Failed to create calendar event:', eventResult.error);
        return res.status(500).json({ 
          error: `Failed to create calendar event: ${eventResult.error}` 
        });
      }
    }

    // Save interview to database
    const insertResult = await pool.query(`
      INSERT INTO interviews (
        candidate_id,
        job_id,
        interview_stage,
        scheduled_by,
        interviewer_email,
        interviewer_name,
        start_time,
        end_time,
        duration_minutes,
        meeting_title,
        additional_notes,
        calendar_event_id,
        meet_link,
        status,
        scheduled_datetime,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $7, NOW())
      RETURNING interview_id as id
    `, [
      candidateId,
      jobId,
      interviewStage,
      userId,
      interviewerEmail,
      interviewerName,
      startDateTime,
      endDateTime,
      duration,
      meetingTitle,
      additionalNotes,
      calendarEventId,
      meetLink,
      'scheduled'
    ]);

    const interviewId = insertResult.rows[0].id;
    console.log(`✅ Interview saved to database: ${interviewId}`);

    // Emit realtime event
    try {
      const jobRow = await pool.query('SELECT account_id FROM jobs_enhanced WHERE id = $1', [jobId]);
      emit('interview_scheduled', { accountId: jobRow.rows[0]?.account_id || null, jobId, candidateId, interviewId });
    } catch (_) {}

    // Save interview_scheduled to stage_history for confirmation indicator
    if (candidateId && jobId) {
      try {
        await pool.query(`
          UPDATE candidate_pipeline_stages
          SET stage_history = stage_history || $1::jsonb
          WHERE candidate_id = $2 AND job_id = $3
        `, [
          JSON.stringify([{
            type: 'interview_scheduled',
            interviewStage,
            interviewId,
            scheduledAt: new Date().toISOString(),
            scheduledBy: userId,
            meetLink: meetLink || null
          }]),
          candidateId,
          parseInt(jobId)
        ]);
      } catch (e) {
        console.warn('Could not save interview info to stage history:', e.message);
      }
    }

    // Send email invitation to CANDIDATE
    const emailResult = await gmailService.sendInterviewInvitation(userId, {
      candidateName,
      candidateEmail,
      jobTitle,
      interviewStage,
      interviewerName: interviewerName || 'Our team',
      startDateTime,
      duration,
      meetLink,
      additionalNotes,
      calendarEventId
    });

    if (emailResult.success) {
      console.log(`✅ Interview invitation email sent to ${candidateEmail}`);
      await pool.query(`UPDATE interviews SET email_message_id = $1 WHERE interview_id = $2`, [emailResult.messageId, interviewId]);
    } else {
      console.error('❌ Failed to send candidate email:', emailResult.error);
    }

    // NOTE: Interviewer already receives a Google Calendar invite via sendUpdates:'all'
    // No need to send a separate email — that was causing duplicate emails.

    res.json({
      success: true,
      message: 'Interview scheduled successfully',
      interview: {
        id: interviewId,
        calendarEventId,
        meetLink,
        emailSent: emailResult.success
      }
    });

  } catch (error) {
    console.error('❌ Error scheduling interview:', error);
    res.status(500).json({ 
      error: error.message || 'Failed to schedule interview' 
    });
  }
});

/**
 * GET /api/interviews/candidate/:candidateId
 * Get all interviews for a candidate
 */
router.get('/candidate/:candidateId', authenticateToken, async (req, res) => {
  try {
    const { candidateId } = req.params;

    const result = await pool.query(`
      SELECT 
        i.*,
        u.name as scheduled_by_name,
        u.email as scheduled_by_email
      FROM interviews i
      LEFT JOIN users u ON i.scheduled_by = u.id
      WHERE i.candidate_id = $1
      ORDER BY i.start_time DESC
    `, [candidateId]);    res.json({
      success: true,
      interviews: result.rows
    });

  } catch (error) {
    console.error('Error fetching interviews:', error);
    res.status(500).json({ error: 'Failed to fetch interviews' });
  }
});

/**
 * GET /api/interviews/job/:jobId
 * Get all interviews for a job
 */
router.get('/job/:jobId', authenticateToken, async (req, res) => {
  try {
    const { jobId } = req.params;

    const result = await pool.query(`
      SELECT 
        i.*,
        c.full_name as candidate_name,
        c.email as candidate_email,
        u.name as scheduled_by_name
      FROM interviews i
      LEFT JOIN candidates c ON i.candidate_id = c.candidate_id
      LEFT JOIN users u ON i.scheduled_by = u.id
      WHERE i.job_id = $1
      ORDER BY i.start_time DESC
    `, [jobId]);

    res.json({
      success: true,
      interviews: result.rows
    });

  } catch (error) {
    console.error('Error fetching interviews:', error);
    res.status(500).json({ error: 'Failed to fetch interviews' });
  }
});

/**
 * PUT /api/interviews/:interviewId/reschedule
 * Reschedule an interview
 */
router.put('/:interviewId/reschedule', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    const { interviewId } = req.params;
    const { startDateTime, endDateTime, duration, additionalNotes } = req.body;

    // Get existing interview
    const interviewResult = await pool.query(
      'SELECT * FROM interviews WHERE interview_id = $1',
      [interviewId]
    );

    if (interviewResult.rows.length === 0) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    const interview = interviewResult.rows[0];

    if (await isRestricted(interview.candidate_id)) {
      return res.status(403).json({ error: 'This candidate is restricted and cannot be scheduled for an interview. Remove the restriction first.' });
    }

    // Update calendar event if exists
    if (interview.calendar_event_id) {
      const updateResult = await calendarService.updateEvent(
        userId,
        interview.calendar_event_id,
        {
          start: {
            dateTime: startDateTime,
            timeZone: 'Asia/Kolkata'
          },
          end: {
            dateTime: endDateTime,
            timeZone: 'Asia/Kolkata'
          },
          description: additionalNotes
        }
      );

      if (!updateResult.success) {
        return res.status(500).json({ 
          error: `Failed to update calendar event: ${updateResult.error}` 
        });
      }
    }

    // Update database
    await pool.query(`
      UPDATE interviews 
      SET 
        start_time = $1,
        end_time = $2,
        duration_minutes = $3,
        additional_notes = $4,
        updated_at = NOW()
      WHERE interview_id = $5
    `, [startDateTime, endDateTime, duration, additionalNotes, interviewId]);

    res.json({
      success: true,
      message: 'Interview rescheduled successfully'
    });

  } catch (error) {
    console.error('Error rescheduling interview:', error);
    res.status(500).json({ error: 'Failed to reschedule interview' });
  }
});

/**
 * DELETE /api/interviews/:interviewId
 * Cancel an interview
 */
router.delete('/:interviewId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    const { interviewId } = req.params;

    // Get existing interview
    const interviewResult = await pool.query(
      'SELECT * FROM interviews WHERE interview_id = $1',
      [interviewId]
    );

    if (interviewResult.rows.length === 0) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    const interview = interviewResult.rows[0];

    // Cancel calendar event if exists
    if (interview.calendar_event_id) {
      await calendarService.cancelEvent(
        userId,
        interview.calendar_event_id,
        true // Send cancellation notifications
      );
    }

    // Update status in database (soft delete)
    await pool.query(`
      UPDATE interviews 
      SET 
        status = 'cancelled',
        updated_at = NOW()
      WHERE interview_id = $1
    `, [interviewId]);

    res.json({
      success: true,
      message: 'Interview cancelled successfully'
    });

  } catch (error) {
    console.error('Error cancelling interview:', error);
    res.status(500).json({ error: 'Failed to cancel interview' });
  }
});

/**
 * POST /api/interviews/:interviewId/complete
 * Mark interview as completed
 */
router.post('/:interviewId/complete', authenticateToken, async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { feedback, rating } = req.body;

    await pool.query(`
      UPDATE interviews 
      SET 
        status = 'completed',
        feedback = $1,
        rating = $2,
        completed_at = NOW(),
        updated_at = NOW()
      WHERE interview_id = $3
    `, [feedback, rating, interviewId]);

    res.json({
      success: true,
      message: 'Interview marked as completed'
    });

  } catch (error) {
    console.error('Error completing interview:', error);
    res.status(500).json({ error: 'Failed to complete interview' });
  }
});

/**
 * GET /api/interviews/upcoming
 * Get upcoming interviews for current user
 */
router.get('/upcoming', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    const userEmail = req.user?.email;

    const result = await pool.query(`
      SELECT 
        i.*,
        c.full_name as candidate_name,
        c.email as candidate_email,
        j.title as job_title
      FROM interviews i
      LEFT JOIN candidates c ON i.candidate_id = c.candidate_id
      LEFT JOIN jobs_enhanced j ON i.job_id = j.id
      WHERE (i.scheduled_by = $1 OR i.interviewer_email = $2)
        AND i.status = 'scheduled'
        AND i.start_time > NOW()
      ORDER BY i.start_time ASC
      LIMIT 10
    `, [userId, userEmail]);

    res.json({
      success: true,
      interviews: result.rows
    });

  } catch (error) {
    console.error('Error fetching upcoming interviews:', error);
    res.status(500).json({ error: 'Failed to fetch upcoming interviews' });
  }
});

/**
 * GET /api/interviews/booked-slots
 * Get all booked time slots for an interviewer on a given date
 */
router.get('/booked-slots', authenticateToken, async (req, res) => {
  try {
    const { interviewerEmail, date } = req.query;
    if (!interviewerEmail || !date) return res.json({ slots: [] });

    const dayStart = new Date(date + 'T00:00:00').toISOString();
    const dayEnd = new Date(date + 'T23:59:59').toISOString();

    const result = await pool.query(`
      SELECT start_time FROM interviews
      WHERE interviewer_email = $1
        AND status NOT IN ('cancelled', 'completed')
        AND start_time >= $2
        AND start_time <= $3
    `, [interviewerEmail, dayStart, dayEnd]);

    res.json({ slots: result.rows.map(r => r.start_time) });
  } catch (error) {
    console.error('Error fetching booked slots:', error);
    res.json({ slots: [] });
  }
});

/**
 * POST /api/interviews/check-availability
 * Check if an interviewer has a conflict at the given time slot
 */
router.post('/check-availability', authenticateToken, async (req, res) => {
  try {
    const { interviewerEmail, startDateTime, endDateTime } = req.body;
    if (!interviewerEmail || !startDateTime || !endDateTime) {
      return res.json({ available: true });
    }

    const result = await pool.query(`
      SELECT interview_id, meeting_title, start_time, end_time
      FROM interviews
      WHERE interviewer_email = $1
        AND status NOT IN ('cancelled', 'completed')
        AND start_time < $3
        AND end_time > $2
      LIMIT 1
    `, [interviewerEmail, startDateTime, endDateTime]);

    if (result.rows.length > 0) {
      const conflict = result.rows[0];
      const conflictTime = new Date(conflict.start_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      return res.json({
        available: false,
        conflict: { title: conflict.meeting_title, time: conflictTime }
      });
    }

    res.json({ available: true });
  } catch (error) {
    console.error('Error checking availability:', error);
    res.json({ available: true }); // Fail open
  }
});

/**
 * POST /api/interviews/send-test
 * Send an assessment/test link to a candidate via the user's connected Google account (Gmail API)
 */
router.post('/send-test', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    const {
      candidateId,
      candidateName,
      candidateEmail,
      jobTitle,
      jobId,
      testLink,
      testName,
      instructions,
      deadline
    } = req.body;

    if (!candidateEmail || !testLink || !jobTitle) {
      return res.status(400).json({ error: 'candidateEmail, testLink, and jobTitle are required' });
    }

    if (await isRestricted(candidateId, candidateEmail)) {
      return res.status(403).json({ error: 'This candidate is restricted and cannot be sent a test. Remove the restriction first.' });
    }

    // Must have connected Google account (same as interview scheduling)
    const hasGoogleAccount = await googleOAuthService.hasConnectedAccount(userId);
    if (!hasGoogleAccount) {
      return res.status(400).json({
        error: 'Please connect your Google account in settings to send assessment emails'
      });
    }

    const htmlBody = buildAssessmentInvitationHtml({
      candidateName,
      jobTitle,
      testName,
      testLink,
      deadline,
      instructions
    });

    const emailResult = await gmailService.sendEmail(userId, {
      to: candidateEmail,
      subject: `Assessment Invitation: ${testName || 'Online Assessment'} — ${jobTitle}`,
      htmlBody
    });

    if (!emailResult.success) {
      return res.status(500).json({ error: emailResult.error || 'Failed to send assessment email' });
    }

    // Save test info to stage history so it shows on the timeline
    if (candidateId && jobId) {
      try {
        await pool.query(`
          UPDATE candidate_pipeline_stages
          SET stage_history = stage_history || $1::jsonb
          WHERE candidate_id = $2 AND job_id = $3
        `, [
          JSON.stringify([{
            type: 'assessment_sent',
            testName: testName || 'Online Assessment',
            testLink,
            sentAt: new Date().toISOString(),
            sentBy: userId
          }]),
          candidateId,
          parseInt(jobId)
        ]);
      } catch (e) {
        console.warn('Could not save test info to stage history:', e.message);
      }
    }
    res.json({ success: true, message: `Assessment email sent to ${candidateEmail}`, messageId: emailResult.messageId });

  } catch (error) {
    console.error('Error sending test link:', error);
    res.status(500).json({ error: error.message || 'Failed to send test link' });
  }
});

module.exports = router;
