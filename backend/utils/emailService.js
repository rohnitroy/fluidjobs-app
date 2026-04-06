const nodemailer = require('nodemailer');

// Create a fresh transporter on each send to avoid stale connection issues
function createTransporter() {
  return nodemailer.createTransport({
    host: 'smtp.dreamhost.com',
    port: 587,          // 587 STARTTLS — more reliable on cloud hosts than 465
    secure: false,      // false = STARTTLS (upgrades after connect)
    auth: {
      user: process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai',
      pass: process.env.EMAIL_NOREPLY_PASS
    },
    tls: {
      rejectUnauthorized: false
    },
    connectionTimeout: 20000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
}

// Startup check (non-blocking, informational only)
const _startupTransporter = nodemailer.createTransport({
  host: 'smtp.dreamhost.com',
  port: 587,
  secure: false,
  auth: { user: process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai', pass: process.env.EMAIL_NOREPLY_PASS },
  tls: { rejectUnauthorized: false },
  connectionTimeout: 10000
});
_startupTransporter.verify((error) => {
  if (error) {
    console.warn('⚠️  Email SMTP startup check failed:', error.message);
  } else {
    console.log('✅ Email service ready (Dreamhost SMTP - noreply@fluidjobs.ai)');
  }
});

/**
 * Send email via Dreamhost SMTP
 * Creates a fresh connection per send to avoid stale connection issues.
 * Supports both old signature: sendEmail('noreply', { to, subject, html })
 * And new signature: sendEmail({ to, subject, html })
 */
const sendEmail = async (typeOrOptions, optionsArg) => {
  const options = optionsArg || typeOrOptions;
  const { to, subject, html, text, replyTo } = options;

  // Validate required fields
  if (!to || !subject) {
    return { success: false, error: 'Missing required fields: to, subject' };
  }

  if (!process.env.EMAIL_NOREPLY_PASS) {
    console.error('❌ EMAIL_NOREPLY_PASS not set in environment');
    return { success: false, error: 'Email service not configured (missing credentials)' };
  }

  const transporter = createTransporter();

  try {
    const info = await transporter.sendMail({
      from: `"Fluid.live" <${process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai'}>`,
      to,
      subject,
      html,
      text: text || (html ? html.replace(/<[^>]*>/g, '') : ''),
      replyTo: replyTo || undefined
    });

    console.log(`✅ Email sent to ${to} (Message ID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };

  } catch (error) {
    console.error('❌ Email send error:', error.message);
    return { success: false, error: error.message };
  } finally {
    transporter.close();
  }
};

module.exports = { sendEmail };
