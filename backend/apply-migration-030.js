const pool = require('./config/database');

async function run() {
  await pool.query(`ALTER TABLE jobs_enhanced ADD COLUMN IF NOT EXISTS team_assignments JSONB DEFAULT '{}'::jsonb`);
  console.log('Migration 030 applied: team_assignments column added');
  process.exit(0);
}

run().catch(e => { console.error(e.message); process.exit(1); });
