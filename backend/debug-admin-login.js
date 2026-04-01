require('dotenv').config();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const pool = new Pool({ host: '72.60.103.151', port: 5432, user: 'fluidadmin', password: 'admin123', database: 'fluiddb' });

async function run() {
  const email = 'deepak@fluid.live';
  const password = 'Fluid@123';

  console.log('Step 1: Query user...');
  const result = await pool.query(
    'SELECT id, email, name, role, password_hash, profile_picture FROM users WHERE LOWER(email) = LOWER($1) AND is_active = true',
    [email]
  );
  console.log('Found:', result.rows.length, 'user(s)');
  if (result.rows.length === 0) { console.log('No user found'); await pool.end(); return; }

  const admin = result.rows[0];
  console.log('User:', admin.id, admin.email, admin.role);

  console.log('Step 2: Verify password...');
  const valid = await bcrypt.compare(password, admin.password_hash);
  console.log('Password valid:', valid);
  if (!valid) { console.log('Wrong password'); await pool.end(); return; }

  console.log('Step 3: Generate JWT...');
  const jwtSecret = process.env.JWT_SECRET;
  console.log('JWT_SECRET set:', !!jwtSecret);
  const token = jwt.sign({ adminId: admin.id, id: admin.id, email: admin.email, name: admin.name, role: admin.role || 'Admin' }, jwtSecret, { expiresIn: '7d' });
  console.log('Token generated:', token.slice(0, 30) + '...');

  console.log('Step 4: logAudit...');
  const { logAudit } = require('./middleware/auditLogger');
  await logAudit(admin.id, admin.name, 'LOGIN', `Admin logged in: ${admin.email}`, 'user', admin.id, null);
  console.log('logAudit done');

  console.log('\n✅ All steps passed — login should work');
  console.log('Response would be:', JSON.stringify({ user: { id: admin.id, email: admin.email, name: admin.name, role: admin.role }, token: token.slice(0,20)+'...' }));

  await pool.end();
}
run().catch(e => { console.error('CRASH:', e.message, e.stack); process.exit(1); });
