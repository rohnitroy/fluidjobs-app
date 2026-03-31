const { Pool } = require('pg');
const pool = new Pool({ host: '72.60.103.151', port: 5432, user: 'fluidadmin', password: 'admin123', database: 'fluiddb' });

async function run() {
  const users = await pool.query("SELECT id, email, name, role FROM users WHERE role IN ('SuperAdmin','Admin','superadmin','admin') ORDER BY id LIMIT 5");
  console.log('USERS:', JSON.stringify(users.rows, null, 2));

  const candidates = await pool.query("SELECT candidate_id, full_name, email FROM candidates WHERE email IS NOT NULL LIMIT 3");
  console.log('CANDIDATES:', JSON.stringify(candidates.rows, null, 2));

  const jobs = await pool.query("SELECT id, title, status FROM jobs_enhanced WHERE status IN ('published','active','Open') LIMIT 3");
  console.log('JOBS:', JSON.stringify(jobs.rows, null, 2));

  const tokens = await pool.query("SELECT user_id, connected_email FROM user_google_tokens LIMIT 5");
  console.log('GOOGLE_TOKENS:', JSON.stringify(tokens.rows, null, 2));

  const staffEmails = await pool.query("SELECT id, email, name, role FROM users WHERE role IN ('SuperAdmin','Admin','Recruiter','HR') AND email IS NOT NULL LIMIT 10");
  console.log('STAFF_FOR_NOTIFICATIONS:', JSON.stringify(staffEmails.rows, null, 2));

  await pool.end();
}
run().catch(e => { console.error(e.message); process.exit(1); });
