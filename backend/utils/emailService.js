const nodemailer = require('nodemailer');

// Dreamhost SMTP transporter for noreply@fluidjobs.ai
let transporter = null;

try {
  transporter = nodemailer.createTransport({
    host: 'smtp.dreamhost.com',
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai',
      pass: process.env.EMAIL_NOREPLY_PASS
    },
    tls: {
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2'
    }
  });

  transporter.verify((error) => {
    if (error) {
      // Non-fatal — email will still be attempted when needed
      console.warn('⚠️  Email service SMTP check failed (will retry on send):', error.message);
    } else {
      console.log('✅ Email service ready (Dreamhost SMTP - noreply@fluidjobs.ai)');
    }
  });
} catch (error) {
  console.error('❌ Failed to create email transporter:', error.message);
}

/**
 * Send email via Dreamhost SMTP
 * Supports both old signature: sendEmail('noreply', { to, subject, html })
 * And new signature: sendEmail({ to, subject, html })
 */
const sendEmail = async (typeOrOptions, optionsArg) => {
  // Handle both old signature sendEmail('noreply', {...}) and new sendEmail({...})
  const options = optionsArg || typeOrOptions;
  const { to, subject, html, text, replyTo } = options;

  try {
    if (!transporter) {
      throw new Error('Email transporter not initialized');
    }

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
  }
};

module.exports = { sendEmail };
