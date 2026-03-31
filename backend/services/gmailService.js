const { google } = require('googleapis');
const googleOAuthService = require('./googleOAuthService');
const pool = require('../config/database');

class GmailService {
  /**
   * Send email via Gmail API
   * @param {number} userId - User ID (sender)
   * @param {Object} emailData - Email details
   * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
   */
  async sendEmail(userId, emailData) {
    try {
      const { to, subject, htmlBody, cc, bcc, replyTo } = emailData;

      // Get authenticated Gmail client
      const authClient = await googleOAuthService.getAuthenticatedClient(userId);
      
      if (!authClient) {
        throw new Error('No Google account connected. Please connect your Google account in settings.');
      }

      const gmail = google.gmail({ version: 'v1', auth: authClient.client });

      // Build email message
      const messageParts = [
        `From: ${authClient.email}`,
        `To: ${to}`,
        subject ? `Subject: ${subject}` : '',
        cc ? `Cc: ${cc}` : '',
        bcc ? `Bcc: ${bcc}` : '',
        replyTo ? `Reply-To: ${replyTo}` : '',
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=utf-8',
        '',
        htmlBody
      ];

      const message = messageParts.filter(Boolean).join('\n');

      // Encode message in base64url format
      const encodedMessage = Buffer.from(message)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      // Send email
      const response = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedMessage
        }
      });

      console.log(`✅ Email sent successfully via Gmail API (Message ID: ${response.data.id})`);

      // Log email in database
      await this.logEmail({
        userId,
        recipientEmail: to,
        subject,
        messageId: response.data.id,
        status: 'sent',
        sentVia: 'gmail_api',
        senderEmail: authClient.email
      });

      return {
        success: true,
        messageId: response.data.id
      };

    } catch (error) {
      console.error('❌ Error sending email via Gmail:', error);

      // Log failed email
      try {
        await this.logEmail({
          userId,
          recipientEmail: emailData.to,
          subject: emailData.subject,
          status: 'failed',
          errorMessage: error.message,
          sentVia: 'gmail_api'
        });
      } catch (logError) {
        console.error('Failed to log email error:', logError);
      }

      return {
        success: false,
        error: error.message || 'Failed to send email'
      };
    }
  }

  /**
   * Send interview invitation email
   * @param {number} userId - User ID (sender)
   * @param {Object} interviewData - Interview details
   * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
   */
  async sendInterviewInvitation(userId, interviewData) {
    const {
      candidateName,
      candidateEmail,
      jobTitle,
      interviewStage,
      interviewerName,
      startDateTime,
      duration,
      meetLink,
      additionalNotes,
      calendarEventId
    } = interviewData;

    // Format date and time
    const startDate = new Date(startDateTime);
    const dateStr = startDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    const timeStr = startDate.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });

    // Build HTML email
    const htmlBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @media (prefers-color-scheme: dark) {
      body { background: #0f172a !important; color: #f9fafb !important; }
      .container { background: #1e293b !important; border-color: #334155 !important; }
      .header { background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%) !important; }
      .info-box { background: #0f172a !important; border-color: #334155 !important; }
      .info-label { color: #9ca3af !important; }
      .info-value { color: #f9fafb !important; }
      .footer { background: #0f172a !important; color: #9ca3af !important; }
    }
    @media (prefers-color-scheme: light) {
      body { background: #f9fafb !important; color: #111827 !important; }
      .container { background: #ffffff !important; border-color: #e5e7eb !important; }
      .header { background: linear-gradient(135deg, #ffffff 0%, #f9fafb 100%) !important; }
      .info-box { background: #f9fafb !important; border-color: #e5e7eb !important; }
      .info-label { color: #6b7280 !important; }
      .info-value { color: #111827 !important; }
      .footer { background: #f9fafb !important; color: #6b7280 !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div class="container" style="max-width: 600px; margin: 0 auto; border: 1px solid; border-radius: 16px; overflow: hidden;">
    <!-- Header -->
    <div class="header" style="padding: 32px; text-align: center; border-bottom: 1px solid;">
      <h1 style="margin: 0 0 8px 0; font-size: 24px; font-weight: 700;">Interview Invitation</h1>
      <p style="margin: 0; font-size: 16px; opacity: 0.8;">${jobTitle}</p>
    </div>

    <!-- Content -->
    <div style="padding: 32px;">
      <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6;">
        Dear ${candidateName},
      </p>

      <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6;">
        We are pleased to invite you for the <strong>${interviewStage}</strong> round of interviews for the <strong>${jobTitle}</strong> position at Fluid.live.
      </p>

      <!-- Interview Details -->
      <div class="info-box" style="padding: 20px; border: 1px solid; border-radius: 12px; margin-bottom: 24px;">
        <h3 style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600;">Interview Details</h3>
        
        <div style="margin-bottom: 12px;">
          <div class="info-label" style="font-size: 13px; font-weight: 500; margin-bottom: 4px;">📅 Date</div>
          <div class="info-value" style="font-size: 15px; font-weight: 600;">${dateStr}</div>
        </div>

        <div style="margin-bottom: 12px;">
          <div class="info-label" style="font-size: 13px; font-weight: 500; margin-bottom: 4px;">🕐 Time</div>
          <div class="info-value" style="font-size: 15px; font-weight: 600;">${timeStr} (${duration} minutes)</div>
        </div>

        <div style="margin-bottom: 12px;">
          <div class="info-label" style="font-size: 13px; font-weight: 500; margin-bottom: 4px;">👤 Interviewer</div>
          <div class="info-value" style="font-size: 15px; font-weight: 600;">${interviewerName}</div>
        </div>

        ${meetLink ? `
        <div style="margin-top: 20px; padding-top: 16px; border-top: 1px solid;">
          <a href="${meetLink}" style="display: inline-block; padding: 12px 24px; background: linear-gradient(135deg, #4285f4 0%, #0060ff 100%); color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600; font-size: 14px;">
            🎥 Join Google Meet
          </a>
        </div>
        ` : ''}
      </div>

      ${additionalNotes ? `
      <div class="info-box" style="padding: 20px; border: 1px solid; border-radius: 12px; margin-bottom: 24px;">
        <h3 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 600;">Additional Notes</h3>
        <p style="margin: 0; font-size: 14px; line-height: 1.6;">${additionalNotes}</p>
      </div>
      ` : ''}

      <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6;">
        A calendar invitation has been sent to your email. Please accept it to add this interview to your calendar.
      </p>

      <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6;">
        If you need to reschedule or have any questions, please reply to this email.
      </p>

      <p style="margin: 0; font-size: 16px; line-height: 1.6;">
        We look forward to speaking with you!
      </p>

      <p style="margin: 24px 0 0 0; font-size: 16px; line-height: 1.6;">
        Best regards,<br>
        <strong>Fluid.live Recruitment Team</strong>
      </p>
    </div>

    <!-- Footer -->
    <div class="footer" style="padding: 20px 32px; text-align: center; border-top: 1px solid; font-size: 13px;">
      <p style="margin: 0;">
        This is an automated email from Fluid.live. Please do not reply to this email.
      </p>
    </div>
  </div>
</body>
</html>
    `;

    return await this.sendEmail(userId, {
      to: candidateEmail,
      subject: `Interview Invitation: ${interviewStage} - ${jobTitle}`,
      htmlBody
    });
  }

  /**
   * Log email in database
   * @param {Object} logData - Email log data
   */
  async logEmail(logData) {
    try {
      const {
        userId,
        recipientEmail,
        subject,
        messageId,
        status,
        errorMessage,
        sentVia,
        senderEmail
      } = logData;

      // Map to actual email_logs schema (sender_user_id, gmail_message_id, delivery_status, email_type)
      await pool.query(`
        INSERT INTO email_logs (
          sender_user_id,
          recipient_email,
          sender_email,
          subject,
          gmail_message_id,
          delivery_status,
          error_message,
          email_type,
          sent_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      `, [
        userId || null,
        recipientEmail,
        senderEmail || null,
        subject || null,
        messageId || null,
        status === 'sent' ? 'delivered' : status,
        errorMessage || null,
        sentVia || 'gmail_api'
      ]);

    } catch (error) {
      // Non-fatal — don't let logging failures break email sending
      console.error('Error logging email:', error.message);
    }
  }

  /**
   * Get email logs for a user
   * @param {number} userId - User ID
   * @param {number} limit - Number of logs to retrieve
   * @returns {Promise<Array>}
   */
  async getEmailLogs(userId, limit = 50) {
    try {
      const result = await pool.query(`
        SELECT 
          email_log_id as id,
          recipient_email,
          sender_email,
          subject,
          gmail_message_id as message_id,
          delivery_status as status,
          error_message,
          email_type as sent_via,
          sent_at
        FROM email_logs
        WHERE sender_user_id = $1
        ORDER BY sent_at DESC
        LIMIT $2
      `, [userId, limit]);

      return result.rows;
    } catch (error) {
      console.error('Error fetching email logs:', error);
      return [];
    }
  }
}

module.exports = new GmailService();
