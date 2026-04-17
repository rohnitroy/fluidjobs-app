const { google } = require('googleapis');
const googleOAuthService = require('./googleOAuthService');
const pool = require('../config/database');
const { buildInterviewInvitationHtml, buildAssessmentInvitationHtml } = require('../utils/emailTemplates');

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

      // Build email message — encode subject for UTF-8 (RFC 2047)
      const encodeSubject = (s) => {
        if (/[^\x00-\x7F]/.test(s)) {
          return `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
        }
        // Replace special arrow chars that cause encoding issues
        return s.replace(/→/g, '->').replace(/←/g, '<-').replace(/[^\x00-\x7F]/g, '');
      };

      // Build headers array (filter out empty optional headers, but keep the blank separator line)
      const headers = [
        `From: "Fluid.live" <${authClient.email}>`,
        `To: ${to}`,
        subject ? `Subject: ${encodeSubject(subject)}` : null,
        cc ? `Cc: ${cc}` : null,
        bcc ? `Bcc: ${bcc}` : null,
        replyTo ? `Reply-To: ${replyTo}` : null,
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=utf-8',
      ].filter(Boolean);

      // RFC 2822 requires exactly one blank line between headers and body
      const message = headers.join('\r\n') + '\r\n\r\n' + (htmlBody || '');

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
    const dateStr = startDate.toLocaleDateString('en-IN', {
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
    });
    const timeStr = startDate.toLocaleTimeString('en-IN', {
      hour: 'numeric', minute: '2-digit', hour12: true
    });

    const htmlBody = buildInterviewInvitationHtml({
      candidateName,
      jobTitle,
      interviewStage,
      interviewerName,
      dateStr,
      timeStr,
      duration,
      meetLink,
      additionalNotes
    });

    return await this.sendEmail(userId, {
      to: candidateEmail,
      subject: `Interview Invitation: ${interviewStage} — ${jobTitle}`,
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
