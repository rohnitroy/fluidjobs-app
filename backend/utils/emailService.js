const nodemailer = require('nodemailer');

/**
 * Send email.
 * Priority:
 *   1. Brevo HTTP API (if BREVO_SMTP_USER + BREVO_SMTP_PASS set) — works on all cloud hosts
 *   2. Resend HTTP API (if RESEND_API_KEY is set)
 *   3. Dreamhost SMTP fallback
 */

async function sendViaBrevoApi(to, subject, html, text) {
  const apiKey = process.env.BREVO_API_KEY || process.env.BREVO_SMTP_PASS;
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      sender: { name: 'Fluid.live', email: process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai' },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text || (html ? html.replace(/<[^>]*>/g, '') : '')
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Brevo API error: ${response.status}`);
  }
  return { success: true, messageId: data.messageId };
}

async function sendViaResend(to, subject, html, text) {
  const fromDomain = process.env.RESEND_FROM_DOMAIN || 'onboarding@resend.dev';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `Fluid.live <${fromDomain}>`,
      to: [to],
      subject,
      html,
      text: text || (html ? html.replace(/<[^>]*>/g, '') : '')
    })
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.name || `Resend API error: ${response.status}`);
  }
  return { success: true, messageId: data.id };
}

function createDreamhostTransporter() {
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

// Startup log
if (process.env.BREVO_SMTP_USER && process.env.BREVO_SMTP_PASS) {
  console.log(`✅ Email service: Brevo HTTP API (from: ${process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai'})`);
} else if (process.env.RESEND_API_KEY) {
  console.log(`✅ Email service: Resend HTTP API (from: ${process.env.RESEND_FROM_DOMAIN || 'onboarding@resend.dev'})`);
} else if (process.env.EMAIL_NOREPLY_PASS) {
  console.log(`✅ Email service: Dreamhost SMTP (from: ${process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai'})`);
} else {
  console.warn('⚠️  No email credentials configured');
}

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

  // 1. Brevo HTTP API (no SMTP port issues on Render)
  if (process.env.BREVO_SMTP_USER && process.env.BREVO_SMTP_PASS) {
    try {
      const result = await sendViaBrevoApi(to, subject, html, text);
      console.log(`✅ Email sent to ${to} via Brevo API (ID: ${result.messageId})`);
      return result;
    } catch (error) {
      console.error('❌ Brevo API error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // 2. Resend HTTP API
  if (process.env.RESEND_API_KEY) {
    try {
      const result = await sendViaResend(to, subject, html, text);
      console.log(`✅ Email sent to ${to} via Resend (ID: ${result.messageId})`);
      return result;
    } catch (error) {
      console.error('❌ Resend API error:', error.message);
      // Fall through to Dreamhost SMTP if Resend fails (e.g. unverified domain)
      console.log('⚠️  Falling back to Dreamhost SMTP...');
    }
  }

  // 3. Dreamhost SMTP fallback
  if (!process.env.EMAIL_NOREPLY_PASS) {
    console.error('❌ No email credentials set');
    return { success: false, error: 'Email service not configured' };
  }

  const transporter = createDreamhostTransporter();
  try {
    const info = await transporter.sendMail({
      from: `"Fluid.live" <${process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai'}>`,
      to, subject, html,
      text: text || (html ? html.replace(/<[^>]*>/g, '') : ''),
      replyTo: replyTo || undefined
    });
    console.log(`✅ Email sent to ${to} via Dreamhost (ID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('❌ Dreamhost SMTP error:', error.message);
    return { success: false, error: error.message };
  } finally {
    transporter.close();
  }
};

module.exports = { sendEmail };
