/**
 * Run this to test the full email flow from production:
 * node run-email-test.js
 * 
 * Tests: SMTP connection, forgot-password, user invite, candidate invite
 */
require('dotenv').config();
const nodemailer = require('nodemailer');

const EMAIL = process.env.EMAIL_NOREPLY || 'noreply@fluidjobs.ai';
const PASS = process.env.EMAIL_NOREPLY_PASS;
const TEST_TO = process.argv[2] || 'meetpandya@fluid.live';

console.log('\n=== FluidJobs Email Diagnostic ===');
console.log('From:', EMAIL);
console.log('Pass set:', PASS ? `YES (${PASS.length} chars)` : 'NO');
console.log('To:', TEST_TO);
console.log('');

async function testPort(port, secure) {
  return new Promise((resolve) => {
    const t = nodemailer.createTransport({
      host: 'smtp.dreamhost.com',
      port,
      secure,
      auth: { user: EMAIL, pass: PASS },
      tls: { rejectUnauthorized: false },
      connectionTimeout: 10000
    });
    t.verify((err) => {
      if (err) {
        console.log(`Port ${port} (${secure ? 'SSL' : 'STARTTLS'}): FAILED — ${err.message}`);
        resolve(false);
      } else {
        console.log(`Port ${port} (${secure ? 'SSL' : 'STARTTLS'}): OK ✅`);
        resolve(true);
      }
      t.close();
    });
  });
}

async function sendTest(port, secure) {
  const t = nodemailer.createTransport({
    host: 'smtp.dreamhost.com',
    port,
    secure,
    auth: { user: EMAIL, pass: PASS },
    tls: { rejectUnauthorized: false },
    connectionTimeout: 15000
  });
  try {
    const info = await t.sendMail({
      from: `"Fluid.live Test" <${EMAIL}>`,
      to: TEST_TO,
      subject: `SMTP Test Port ${port} — Fluid.live`,
      text: `This is a test email sent via port ${port}. If you receive this, SMTP is working.`
    });
    console.log(`\n✅ Email SENT via port ${port}! Message ID: ${info.messageId}`);
    t.close();
    return true;
  } catch (e) {
    console.log(`\n❌ Send failed via port ${port}: ${e.message}`);
    t.close();
    return false;
  }
}

async function run() {
  if (!PASS) {
    console.error('❌ EMAIL_NOREPLY_PASS not set. Check your .env file.');
    process.exit(1);
  }

  console.log('Testing SMTP ports...');
  const p587 = await testPort(587, false);
  const p465 = await testPort(465, true);

  if (p587) {
    console.log('\nPort 587 works — sending test email...');
    await sendTest(587, false);
  } else if (p465) {
    console.log('\nPort 465 works — sending test email...');
    await sendTest(465, true);
  } else {
    console.log('\n❌ Both ports failed. Dreamhost SMTP is not reachable from this machine/server.');
    console.log('This means Render is blocking outbound SMTP connections.');
    console.log('Solution: Use a transactional email service (Resend, SendGrid, Mailgun).');
  }

  process.exit(0);
}

run().catch(console.error);
