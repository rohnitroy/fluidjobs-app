/**
 * Removes duplicate bulk-imported candidates, keeping only the earliest record per email.
 * Run: node cleanup-bulk-duplicates.js
 */
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ host: '72.60.103.151', port: 5432, user: 'fluidadmin', password: 'admin123', database: 'fluiddb' });

async function run() {
  const client = await pool.connect();
  try {
    // Find duplicates — same email, keep the one with the earliest created_at
    const dupes = await client.query(`
      SELECT email, COUNT(*) as cnt, MIN(created_at) as first_created
      FROM candidates
      WHERE source = 'Bulk Import'
      GROUP BY email
      HAVING COUNT(*) > 1
    `);
    console.log(`Found ${dupes.rows.length} emails with duplicates`);

    let deleted = 0;
    for (const row of dupes.rows) {
      // Delete all but the earliest record for this email
      const result = await client.query(`
        DELETE FROM candidates
        WHERE email = $1
          AND source = 'Bulk Import'
          AND created_at > $2
        RETURNING candidate_id
      `, [row.email, row.first_created]);
      deleted += result.rows.length;
      console.log(`  ${row.email}: deleted ${result.rows.length} duplicate(s)`);
    }

    console.log(`\n✅ Cleanup complete. Deleted ${deleted} duplicate candidate(s).`);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
run();
