/**
 * Creates one sample login per staff role in a LOCAL development database.
 *
 *   cd backend && node scripts/create-test-users.js
 *
 * Safe to re-run: it only touches the *@test.fluidjobs.local accounts and gives
 * them a new password each time. Set TEST_USER_PASSWORD to choose your own.
 */
const crypto = require('crypto');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST);
if (process.env.NODE_ENV !== 'development' || !isLocalHost) {
  console.error('Refusing to run: needs NODE_ENV=development and a localhost DB_HOST.');
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const pool = require('../config/database');

const ROLES = ['SuperAdmin', 'Admin', 'HR', 'Recruiter', 'Sales', 'Interviewer'];

async function main() {
  const password = process.env.TEST_USER_PASSWORD || `Test@${crypto.randomBytes(5).toString('hex')}`;
  const hash = await bcrypt.hash(password, 10);
  const client = await pool.connect();
  const logins = [];

  try {
    await client.query('BEGIN');
    for (const role of ROLES) {
      const email = `${role.toLowerCase()}@test.fluidjobs.local`;
      const updated = await client.query(
        'UPDATE users SET password_hash = $1, role = $2, is_active = true WHERE email = $3',
        [hash, role, email]
      );
      if (updated.rowCount === 0) {
        await client.query(
          'INSERT INTO users (name, email, role, password_hash, is_active, created_at) VALUES ($1, $2, $3, $4, true, NOW())',
          [`Test ${role}`, email, role, hash]
        );
      }
      logins.push({ role, email, password });
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  console.table(logins);
}

main()
  .then(() => pool.end())
  .catch((error) => {
    console.error('Could not create test users:', error.message);
    process.exit(1);
  });
