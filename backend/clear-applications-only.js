const pool = require('./config/database');

/**
 * Script to clear only job applications (keeps candidates)
 * Use this to reset applications for testing while preserving candidate data
 * 
 * This will delete:
 * - All job applications
 * - All candidate pipeline stages
 * 
 * This will KEEP:
 * - All candidates (so you can re-apply with same emails)
 * 
 * Run with: node backend/clear-applications-only.js
 */

async function clearApplicationsOnly() {
  try {
    console.log('🔄 Starting cleanup process (applications only)...\n');

    // Step 1: Delete all candidate pipeline stages
    console.log('1️⃣ Deleting candidate pipeline stages...');
    const pipelineResult = await pool.query('DELETE FROM candidate_pipeline_stages RETURNING *');
    console.log(`   ✅ Deleted ${pipelineResult.rowCount} pipeline stage records\n`);

    // Step 2: Delete all job applications
    console.log('2️⃣ Deleting job applications...');
    const applicationsResult = await pool.query('DELETE FROM job_applications RETURNING *');
    console.log(`   ✅ Deleted ${applicationsResult.rowCount} job applications\n`);

    // Step 3: Delete job candidate assignments (recruiter assignments)
    console.log('3️⃣ Deleting job candidate assignments...');
    const assignmentsResult = await pool.query('DELETE FROM job_candidate_assignments RETURNING *');
    console.log(`   ✅ Deleted ${assignmentsResult.rowCount} assignments\n`);

    // Step 4: Delete resume analysis logs
    console.log('4️⃣ Deleting resume analysis logs...');
    const logsResult = await pool.query('DELETE FROM resume_analysis_logs RETURNING *');
    console.log(`   ✅ Deleted ${logsResult.rowCount} analysis logs\n`);

    console.log('═══════════════════════════════════════════════════════');
    console.log('✅ CLEANUP COMPLETE!');
    console.log('═══════════════════════════════════════════════════════');
    console.log('\nSummary:');
    console.log(`  • Pipeline stages: ${pipelineResult.rowCount}`);
    console.log(`  • Job applications: ${applicationsResult.rowCount}`);
    console.log(`  • Assignments: ${assignmentsResult.rowCount}`);
    console.log(`  • Analysis logs: ${logsResult.rowCount}`);
    console.log('\n✨ You can now re-apply to jobs with the same emails!');
    console.log('📝 Note: Candidate data has been preserved.\n');

  } catch (error) {
    console.error('❌ Error during cleanup:', error.message);
    console.error('Error details:', error);
  } finally {
    await pool.end();
  }
}

// Confirmation prompt
console.log('\n⚠️  WARNING: This will delete ALL job applications!');
console.log('   Candidate data will be preserved.');
console.log('   This action cannot be undone.\n');
console.log('   Press Ctrl+C to cancel, or wait 3 seconds to continue...\n');

setTimeout(() => {
  clearApplicationsOnly();
}, 3000);
