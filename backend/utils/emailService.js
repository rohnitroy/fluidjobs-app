const nodemailer = require('nodemailer');

// Dreamhost SMTP Configuration for noreply@fluid.live
const createDreamhostTransporter = () => {
  if (!nodemailer || typeof nodemailer.createTransport !== 'function') {
    console.error('❌ Nodemailer not properly loaded');
    return null;
  }
  
  return nodemailer.createTransport({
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
let transporter = null;
try {
  transporter = createDreamhostTransporter();
  
  if (transporter) {
    // Verify connection on startup
    transporter.verify((error, success) => {
      if (error) {
        console.error('❌ Email service connection failed:', error);
      } else {
        console.log('✅ Email service ready (Dreamhost SMTP)');
      }
    });
  }
} catch (error) {
  console.error('❌ Failed to create email transporter:', error);
}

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
    if (!transporter) {
      throw new Error('Email transporter not initialized');
    }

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
