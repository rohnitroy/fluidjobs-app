const nodemailer = require('nodemailer');

/**
 * Create SMTP transporter.
 * Priority:
 *   1. Resend SMTP (if RESEND_API_KEY is set) — works on all cloud hosts including Render free tier
 *   2. Dreamhost SMTP (fallback, may be blocked on some cloud hosts)
 */
function createTransporter() {
  if (process.env.RESEND_API_KEY) {
    // Resend SMTP — reliable on all cloud hosts, free tier: 3000 emails/month
    return nodemailer.createTransport({
      host: 'smtp.resend.com',
      port: 465,
      secure: true,
      auth: {
        user: 'resend',
        pass: process.env.RESEND_API_KEY
      }
    });
  }

  // Dreamhost SMTP fallback
  return nodemailer.createTransport({
    host: 'smtp.dreamhost.com',
    port: 587,
    secure: false,
    auth: {
      user: process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai',
      pass: process.env.EMAIL_NOREPLY_PASS
    },
    tls: { rejectUnauthorized: false },
    connectionTimeout: 20000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
}

// Startup check
const _t = createTransporter();
_t.verify((error) => {
  if (error) {
    console.warn('⚠️  Email SMTP startup check failed:', error.message);
    if (!process.env.RESEND_API_KEY) {
      console.warn('   Tip: Set RESEND_API_KEY in Render env vars for reliable email delivery.');
    }
  } else {
    const provider = process.env.RESEND_API_KEY ? 'Resend' : 'Dreamhost';
    console.log(`✅ Email service ready (${provider} SMTP)`);
  }
});

/**
 * Send email.
 * Supports both signatures:
 *   sendEmail('noreply', { to, subject, html })
 *   sendEmail({ to, subject, html })
 */
const sendEmail = async (typeOrOptions, optionsArg) => {
  const options = optionsArg || typeOrOptions;
  const { to, subject, html, text, replyTo } = options;

  if (!to || !subject) {
    return { success: false, error: 'Missing required fields: to, subject' };
  }

  const hasCredentials = process.env.RESEND_API_KEY || process.env.EMAIL_NOREPLY_PASS;
  if (!hasCredentials) {
    console.error('❌ No email credentials set (RESEND_API_KEY or EMAIL_NOREPLY_PASS)');
    return { success: false, error: 'Email service not configured' };
  }

  const transporter = createTransporter();
  const fromAddress = process.env.RESEND_API_KEY
    ? `"Fluid.live" <noreply@fluidjobs.ai>`
    : `"Fluid.live" <${process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai'}>`;

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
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
