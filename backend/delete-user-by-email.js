/**
 * Hard-delete a user from the users table by email.
 * Usage: node delete-user-by-email.js deepak@fluid.live
 */
require('dotenv').config();
const pool = require('./config/database');

const email = process.argv[2];
if (!email) {
  console.error('Usage: node delete-user-by-email.js <email>');
  process.exit(1);
}

(async () => {
  try {
    // Check if user exists
    const check = await pool.query(
      'SELECT id, name, email, role, is_active, password_hash IS NULL as no_hash FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    if (check.rows.length === 0) {
      console.log(`No user found with email: ${email}`);
      process.exit(0);
    }

    console.log('Found user(s):');
    check.rows.forEach(r => console.log(r));

    // Clean up related records first to avoid FK violations
    for (const row of check.rows) {
      await pool.query('DELETE FROM account_users WHERE user_id = $1', [row.id]);
      await pool.query('DELETE FROM user_permissions WHERE user_id = $1', [row.id]);
      // Null out granted_by references pointing to this user
      await pool.query('UPDATE user_permissions SET granted_by = NULL WHERE granted_by = $1', [row.id]);
      // Null out invited_by references in user_invites
      await pool.query('UPDATE user_invites SET invited_by = NULL WHERE invited_by = $1', [row.id]);
      // Null out any audit log references
      await pool.query('UPDATE audit_logs SET user_id = NULL WHERE user_id = $1', [row.id]).catch(() => null);
      console.log(`Cleaned up related records for user id=${row.id}`);
    }

    // Hard delete
    const result = await pool.query(
      'DELETE FROM users WHERE LOWER(email) = LOWER($1) RETURNING id, name, email',
      [email]
    );

    console.log(`Deleted ${result.rowCount} user(s):`);
    result.rows.forEach(r => console.log(` - id=${r.id} name=${r.name} email=${r.email}`));
    console.log('\nDone. You can now re-invite this user via the SuperAdmin panel.');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await pool.end();
  }
})();
