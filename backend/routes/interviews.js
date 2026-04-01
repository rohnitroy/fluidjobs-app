const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');
const gmailService = require('../services/gmailService');
const calendarService = require('../services/calendarService');
const googleOAuthService = require('../services/googleOAuthService');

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
        attendees,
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

    // Send email notification to INTERVIEWER (if different from candidate)
    if (interviewerEmail && interviewerEmail !== candidateEmail) {
      const startDate = new Date(startDateTime);
      const dateStr = startDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const timeStr = startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

      await gmailService.sendEmail(userId, {
        to: interviewerEmail,
        subject: `Interview Scheduled: ${interviewStage} — ${candidateName}`,
        htmlBody: `<!DOCTYPE html><html><body style="margin:0;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f9fafb;">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
  <div style="background:linear-gradient(135deg,#1e40af,#3b82f6);padding:24px 32px;">
    <h2 style="margin:0;color:#fff;font-size:18px;font-weight:700;">Interview Scheduled</h2>
    <p style="margin:6px 0 0;color:#bfdbfe;font-size:14px;">${interviewStage} · ${jobTitle}</p>
  </div>
  <div style="padding:28px 32px;">
    <p style="margin:0 0 16px;font-size:15px;color:#374151;">Hi ${interviewerName || 'there'},</p>
    <p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.6;">You have been assigned to interview <strong>${candidateName}</strong> for the <strong>${jobTitle}</strong> position.</p>
    <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:20px;margin:0 0 20px;">
      <div style="margin-bottom:10px;"><span style="font-size:12px;color:#0369a1;font-weight:600;">📅 DATE</span><br><span style="font-size:15px;font-weight:700;color:#0c4a6e;">${dateStr}</span></div>
      <div style="margin-bottom:10px;"><span style="font-size:12px;color:#0369a1;font-weight:600;">🕐 TIME</span><br><span style="font-size:15px;font-weight:700;color:#0c4a6e;">${timeStr} (${duration} minutes)</span></div>
      <div style="margin-bottom:${meetLink ? '16px' : '0'};"><span style="font-size:12px;color:#0369a1;font-weight:600;">👤 CANDIDATE</span><br><span style="font-size:15px;font-weight:700;color:#0c4a6e;">${candidateName}</span><br><span style="font-size:13px;color:#0369a1;">${candidateEmail}</span></div>
      ${meetLink ? `<a href="${meetLink}" style="display:inline-block;padding:10px 20px;background:#0f766e;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">🎥 Join Google Meet</a>` : ''}
    </div>
    ${additionalNotes ? `<p style="margin:0;font-size:14px;color:#374151;line-height:1.6;"><strong>Notes:</strong> ${additionalNotes}</p>` : ''}
  </div>
  <div style="padding:14px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#9ca3af;">Fluid.live Hiring Platform</div>
</div></body></html>`
      }).catch(e => console.warn('Interviewer email failed:', e.message));
      console.log(`✅ Interviewer notification sent to ${interviewerEmail}`);
    }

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
      testLink,
      testName,
      instructions,
      deadline
    } = req.body;

    if (!candidateEmail || !testLink || !jobTitle) {
      return res.status(400).json({ error: 'candidateEmail, testLink, and jobTitle are required' });
    }

    // Must have connected Google account (same as interview scheduling)
    const hasGoogleAccount = await googleOAuthService.hasConnectedAccount(userId);
    if (!hasGoogleAccount) {
      return res.status(400).json({
        error: 'Please connect your Google account in settings to send assessment emails'
      });
    }

    const startDate = new Date();
    const dateStr = startDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f9fafb;">
  <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#7c3aed 0%,#a855f7 100%);padding:32px;text-align:center;">
      <div style="width:56px;height:56px;background:rgba(255,255,255,0.15);border-radius:14px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:28px;">📝</div>
      <h1 style="margin:0 0 6px;color:#fff;font-size:22px;font-weight:700;">Assessment Invitation</h1>
      <p style="margin:0;color:#e9d5ff;font-size:15px;">${jobTitle}</p>
    </div>
    <!-- Body -->
    <div style="padding:32px;">
      <p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.6;">Dear ${candidateName},</p>
      <p style="margin:0 0 20px;font-size:15px;color:#374151;line-height:1.6;">
        As part of the selection process for the <strong>${jobTitle}</strong> position, we would like you to complete the following assessment.
      </p>
      <!-- Assessment Card -->
      <div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:12px;padding:20px;margin:0 0 24px;">
        <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#7c3aed;text-transform:uppercase;letter-spacing:0.05em;">Assessment</p>
        <p style="margin:0 0 12px;font-size:17px;font-weight:700;color:#1e1b4b;">${testName || 'Online Assessment'}</p>
        ${deadline ? `<p style="margin:0;font-size:13px;color:#6b7280;">⏰ Please complete by: <strong>${deadline}</strong></p>` : ''}
      </div>
      ${instructions ? `
      <div style="background:#f8fafc;border-left:3px solid #7c3aed;border-radius:0 8px 8px 0;padding:16px;margin:0 0 24px;">
        <p style="margin:0 0 6px;font-size:12px;font-weight:600;color:#7c3aed;text-transform:uppercase;">Instructions</p>
        <p style="margin:0;font-size:14px;color:#374151;line-height:1.6;">${instructions}</p>
      </div>` : ''}
      <!-- CTA Button -->
      <div style="text-align:center;margin:28px 0;">
        <a href="${testLink}" style="display:inline-block;padding:14px 36px;background:linear-gradient(135deg,#7c3aed,#a855f7);color:#fff;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px;letter-spacing:0.01em;">
          Start Assessment →
        </a>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#9ca3af;text-align:center;">Or copy this link:</p>
      <p style="margin:0 0 24px;font-size:12px;color:#6b7280;text-align:center;word-break:break-all;background:#f9fafb;padding:10px;border-radius:8px;">${testLink}</p>
      <p style="margin:0;font-size:15px;color:#374151;line-height:1.6;">
        Best regards,<br><strong>Fluid.live Recruitment Team</strong>
      </p>
    </div>
    <div style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#9ca3af;">
      Sent on ${dateStr} · Fluid.live Hiring Platform
    </div>
  </div>
</body>
</html>`;

    const emailResult = await gmailService.sendEmail(userId, {
      to: candidateEmail,
      subject: `Assessment Invitation: ${testName || 'Online Assessment'} — ${jobTitle}`,
      htmlBody
    });

    if (!emailResult.success) {
      return res.status(500).json({ error: emailResult.error || 'Failed to send assessment email' });
    }

    console.log(`✅ Assessment email sent to ${candidateEmail} by user ${userId}`);
    res.json({ success: true, message: `Assessment email sent to ${candidateEmail}`, messageId: emailResult.messageId });

  } catch (error) {
    console.error('Error sending test link:', error);
    res.status(500).json({ error: error.message || 'Failed to send test link' });
  }
});

module.exports = router;
