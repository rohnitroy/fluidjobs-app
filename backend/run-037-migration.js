require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ host: '72.60.103.151', port: 5432, user: 'fluidadmin', password: 'admin123', database: 'fluiddb' });

async function run() {
  const client = await pool.connect();
  try {
    console.log('Step 1: Adding columns to interviews...');
    await client.query(`
      ALTER TABLE interviews
        ADD COLUMN IF NOT EXISTS interview_stage VARCHAR(100),
        ADD COLUMN IF NOT EXISTS scheduled_by INTEGER,
        ADD COLUMN IF NOT EXISTS interviewer_email VARCHAR(255),
        ADD COLUMN IF NOT EXISTS interviewer_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS meeting_title VARCHAR(500),
        ADD COLUMN IF NOT EXISTS additional_notes TEXT,
        ADD COLUMN IF NOT EXISTS meet_link TEXT,
        ADD COLUMN IF NOT EXISTS email_message_id VARCHAR(255),
        ADD COLUMN IF NOT EXISTS feedback TEXT,
        ADD COLUMN IF NOT EXISTS rating INTEGER,
        ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ
    `);
    console.log('✅ Columns added');

    console.log('Step 2: Backfilling data...');
    await client.query(`
      UPDATE interviews SET
        interview_stage = interview_round,
        scheduled_by = created_by,
        start_time = scheduled_datetime,
        end_time = scheduled_datetime + (COALESCE(duration_minutes, 60) || ' minutes')::interval,
        meet_link = meeting_link
      WHERE interview_stage IS NULL
    `);
    console.log('✅ Backfill done');

    console.log('Step 3: Creating email_logs table...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS email_logs (
        id SERIAL PRIMARY KEY,
        user_id INTEGER,
        recipient_email VARCHAR(255) NOT NULL,
        sender_email VARCHAR(255),
        subject TEXT,
        message_id VARCHAR(255),
        status VARCHAR(50) NOT NULL DEFAULT 'sent',
        error_message TEXT,
        sent_via VARCHAR(50) DEFAULT 'gmail_api',
        sent_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    console.log('✅ email_logs table created');

    await client.query('CREATE INDEX IF NOT EXISTS idx_email_logs_user_id ON email_logs(user_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON email_logs(sent_at DESC)');
    console.log('✅ Indexes created');

    // Verify final schema
    const r = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'interviews' ORDER BY ordinal_position");
    console.log('\ninterviews columns:', r.rows.map(c => c.column_name).join(', '));

    const el = await client.query("SELECT to_regclass('email_logs') as t");
    console.log('email_logs exists:', !!el.rows[0].t);

    console.log('\n✅ Migration 037 complete');
  } catch (e) {
    console.error('❌ Error:', e.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}
run();
