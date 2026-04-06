const nodemailer = require('nodemailer');

/**
 * Send email.
 * Priority:
 *   1. Resend HTTP API (if RESEND_API_KEY is set) — most reliable, works on all cloud hosts
 *   2. Dreamhost SMTP fallback
 */

async function sendViaResend(to, subject, html, text) {
  // Use verified domain if available, otherwise fall back to Resend's default
  const fromDomain = process.env.RESEND_FROM_DOMAIN || 'onboarding@resend.dev';
  const fromName = 'Fluid.live';

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `${fromName} <${fromDomain}>`,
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
if (process.env.RESEND_API_KEY) {
  const fromDomain = process.env.RESEND_FROM_DOMAIN || 'onboarding@resend.dev';
  console.log(`✅ Email service: Resend HTTP API (from: ${fromDomain})`);
} else if (process.env.EMAIL_NOREPLY_PASS) {
  const t = createDreamhostTransporter();
  t.verify((err) => {
    if (err) console.warn('⚠️  Dreamhost SMTP check failed:', err.message);
    else console.log('✅ Email service: Dreamhost SMTP');
  });
} else {
  console.warn('⚠️  No email credentials configured (RESEND_API_KEY or EMAIL_NOREPLY_PASS)');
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

  // Use Resend HTTP API if key is set
  if (process.env.RESEND_API_KEY) {
    try {
      const result = await sendViaResend(to, subject, html, text);
      console.log(`✅ Email sent to ${to} via Resend (ID: ${result.messageId})`);
      return result;
    } catch (error) {
      console.error('❌ Resend API error:', error.message);
      return { success: false, error: error.message };
    }
  }

  // Fallback: Dreamhost SMTP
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

module.exports = { sendEmail };
