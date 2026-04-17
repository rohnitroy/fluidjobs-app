require('dotenv').config();
const pool = require('./config/database');
const bcrypt = require('bcryptjs');

async function main() {
  const email = process.argv[2] || 'ramsurse2@gmail.com';
  const password = process.argv[3] || 'Rxmbtw@90';

  console.log('Testing login for:', email);

  // Test 1: exact match
  const r1 = await pool.query('SELECT id, name, email, role, is_active, password_hash FROM users WHERE email = $1', [email]);
  console.log('Exact match rows:', r1.rows.length);

  // Test 2: case-insensitive
  try {
    const r2 = await pool.query('SELECT id, name, email, role, is_active, password_hash FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    console.log('LOWER() match rows:', r2.rows.length);
    if (r2.rows.length > 0) {
      const u = r2.rows[0];
      console.log('User:', { id: u.id, name: u.name, email: u.email, role: u.role, is_active: u.is_active, has_hash: !!u.password_hash });
      if (u.password_hash) {
        const valid = await bcrypt.compare(password, u.password_hash);
        console.log('Password valid:', valid);
      }
    }
  } catch (e) {
    console.error('LOWER() error:', e.message);
  }

  // Test 3: password_hash IS NOT NULL
  try {
    const r3 = await pool.query('SELECT id, name, email, role, is_active, password_hash FROM users WHERE LOWER(email) = LOWER($1) AND password_hash IS NOT NULL', [email]);
    console.log('With password_hash IS NOT NULL rows:', r3.rows.length);
  } catch (e) {
    console.error('Query 3 error:', e.message);
  }

  await pool.end();
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
