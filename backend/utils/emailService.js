const nodemailer = require('nodemailer');

// Dreamhost SMTP Configuration for noreply@fluid.live
const createDreamhostTransporter = () => {
  return nodemailer.createTransporter({
    host: 'smtp.dreamhost.com',
    port: 465,
    secure: true, // Use SSL
    auth: {
      user: process.env.EMAIL_NOREPLY || 'noreply@fluid.live',
      pass: process.env.EMAIL_NOREPLY_PASS
    },
    tls: {
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2'
    }
  });
};

// Create transporter
const transporter = createDreamhostTransporter();

// Verify connection on startup
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Email service connection failed:', error);
  } else {
    console.log('✅ Email service ready (Dreamhost SMTP)');
  }
});

/**
 * Send email using Dreamhost SMTP
 * @param {Object} options - Email options
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML body
 * @param {string} options.text - Plain text body (optional)
 * @param {string} options.replyTo - Reply-to address (optional)
 * @returns {Promise<Object>}
 */
const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  try {
    const mailOptions = {
      from: `"Fluid.live" <${process.env.EMAIL_NOREPLY || 'noreply@fluid.live'}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''), // Strip HTML if no text provided
      replyTo: replyTo || undefined
    };

    const info = await transporter.sendMail(mailOptions);
    
    console.log(`✅ Email sent to ${to} (Message ID: ${info.messageId})`);
    
    return {
      success: true,
      messageId: info.messageId
    };

  } catch (error) {
    console.error('❌ Email send error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

module.exports = { sendEmail };
