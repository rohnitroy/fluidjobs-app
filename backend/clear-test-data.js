/**
 * clear-test-data.js
 * Removes ALL candidate data, job applications, pipeline stages, and related records.
 * Run via: node clear-test-data.js
 * 
 * WARNING: This is irreversible. Run only when you want a fresh start.
 */
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function clearTestData() {
  const client = await pool.connect();
  try {
    console.log('🗑️  Starting data cleanup...');
    await client.query('BEGIN');

    // Order matters — delete child tables first to avoid FK violations

    // 1. Pipeline stages
    const ps = await client.query('DELETE FROM candidate_pipeline_stages');
    console.log(`  ✅ Deleted ${ps.rowCount} pipeline stage records`);

    // 2. Stage history (if table exists)
    try {
      const sh = await client.query('DELETE FROM candidate_stage_history');
      console.log(`  ✅ Deleted ${sh.rowCount} stage history records`);
    } catch (e) { console.log('  ⚠️  candidate_stage_history not found, skipping'); }

    // 3. Edit history
    try {
      const eh = await client.query('DELETE FROM candidate_edit_history');
      console.log(`  ✅ Deleted ${eh.rowCount} edit history records`);
    } catch (e) { console.log('  ⚠️  candidate_edit_history not found, skipping'); }

    // 4. Candidate comments
    try {
      const cc = await client.query('DELETE FROM candidate_comments');
      console.log(`  ✅ Deleted ${cc.rowCount} candidate comments`);
    } catch (e) { console.log('  ⚠️  candidate_comments not found, skipping'); }

    // 5. Candidate restrictions
    try {
      const cr = await client.query('DELETE FROM candidate_restrictions');
      console.log(`  ✅ Deleted ${cr.rowCount} candidate restrictions`);
    } catch (e) { console.log('  ⚠️  candidate_restrictions not found, skipping'); }

    // 6. Candidate restriction approvals
    try {
      const cra = await client.query('DELETE FROM candidate_restriction_approvals');
      console.log(`  ✅ Deleted ${cra.rowCount} restriction approvals`);
    } catch (e) { console.log('  ⚠️  candidate_restriction_approvals not found, skipping'); }

    // 7. Job candidate assignments (recruiter assignments)
    const jca = await client.query('DELETE FROM job_candidate_assignments');
    console.log(`  ✅ Deleted ${jca.rowCount} recruiter assignments`);

    // 8. Saved jobs
    try {
      const sj = await client.query('DELETE FROM saved_jobs');
      console.log(`  ✅ Deleted ${sj.rowCount} saved jobs`);
    } catch (e) { console.log('  ⚠️  saved_jobs not found, skipping'); }

    // 9. Interviews
    try {
      const iv = await client.query('DELETE FROM interviews');
      console.log(`  ✅ Deleted ${iv.rowCount} interviews`);
    } catch (e) { console.log('  ⚠️  interviews not found, skipping'); }

    // 10. Job applications
    const ja = await client.query('DELETE FROM job_applications');
    console.log(`  ✅ Deleted ${ja.rowCount} job applications`);

    // 11. Candidates
    const c = await client.query('DELETE FROM candidates');
    console.log(`  ✅ Deleted ${c.rowCount} candidates`);

    await client.query('COMMIT');
    console.log('\n✅ All test data cleared successfully!');
    console.log('   The system is ready for real candidate data.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error during cleanup:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

clearTestData().catch(console.error);
