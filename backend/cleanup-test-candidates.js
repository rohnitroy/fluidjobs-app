/**
 * Cleanup script: removes test/seeded candidates from the database.
 * Targets:
 *   - candidates with emails ending in @test.com or @example.com
 *   - candidates with IDs starting with TEST
 *   - associated job_applications and candidate_pipeline_stages
 */
const pool = require('./config/database');

(async () => {
  try {
    // 1. Find all test candidate IDs
    const testCandidates = await pool.query(`
      SELECT candidate_id, full_name, email
      FROM candidates
      WHERE email ILIKE '%@test.com'
         OR email ILIKE '%@example.com'
         OR candidate_id LIKE 'TEST%'
    `);

    if (testCandidates.rows.length === 0) {
      console.log('No test candidates found.');
      await pool.end();
      return;
    }

    console.log(`Found ${testCandidates.rows.length} test candidates:`);
    testCandidates.rows.forEach(r => console.log(`  - ${r.candidate_id}: ${r.full_name} (${r.email})`));

    const ids = testCandidates.rows.map(r => r.candidate_id);

    // 2. Delete pipeline stages
    const stages = await pool.query(
      `DELETE FROM candidate_pipeline_stages WHERE candidate_id = ANY($1::text[]) RETURNING candidate_id`,
      [ids]
    );
    console.log(`\nDeleted ${stages.rowCount} pipeline stage records`);

    // 3. Delete job applications
    const apps = await pool.query(
      `DELETE FROM job_applications WHERE candidate_id = ANY($1::text[]) RETURNING application_id`,
      [ids]
    );
    console.log(`Deleted ${apps.rowCount} job application records`);

    // 4. Delete candidate_stage_history if it exists
    try {
      const hist = await pool.query(
        `DELETE FROM candidate_stage_history WHERE candidate_id = ANY($1::text[]) RETURNING id`,
        [ids]
      );
      console.log(`Deleted ${hist.rowCount} stage history records`);
    } catch (e) {
      // table may not exist
    }

    // 5. Delete the candidates themselves
    const deleted = await pool.query(
      `DELETE FROM candidates WHERE candidate_id = ANY($1::text[]) RETURNING candidate_id, full_name`,
      [ids]
    );
    console.log(`\nDeleted ${deleted.rowCount} candidates:`);
    deleted.rows.forEach(r => console.log(`  ✓ ${r.candidate_id}: ${r.full_name}`));

    console.log('\nCleanup complete.');
  } catch (err) {
    console.error('Error during cleanup:', err.message);
  } finally {
    await pool.end();
  }
})();
