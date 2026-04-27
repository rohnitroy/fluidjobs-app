const pool = require('./config/database');

/**
 * Script to clear all job applications and related data
 * Use this to reset the system for testing
 * 
 * WARNING: This will delete:
 * - All job applications
 * - All candidate pipeline stages
 * - All candidates (optional - controlled by flag)
 * 
 * Run with: node backend/clear-all-applications.js
 */

async function clearAllApplications() {
  try {
    console.log('🔄 Starting cleanup process...\n');

    // Step 1: Delete all candidate pipeline stages
    console.log('1️⃣ Deleting candidate pipeline stages...');
    const pipelineResult = await pool.query('DELETE FROM candidate_pipeline_stages RETURNING *');
    console.log(`   ✅ Deleted ${pipelineResult.rowCount} pipeline stage records\n`);

    // Step 2: Delete all job applications
    console.log('2️⃣ Deleting job applications...');
    const applicationsResult = await pool.query('DELETE FROM job_applications RETURNING *');
    console.log(`   ✅ Deleted ${applicationsResult.rowCount} job applications\n`);

    // Step 3: Delete all candidates (OPTIONAL - uncomment if you want to delete candidates too)
    // WARNING: This will delete ALL candidate data including bulk imports
    console.log('3️⃣ Deleting all candidates...');
    const candidatesResult = await pool.query('DELETE FROM candidates RETURNING *');
    console.log(`   ✅ Deleted ${candidatesResult.rowCount} candidates\n`);

    // Step 4: Delete candidate comments (if any)
    console.log('4️⃣ Deleting candidate comments...');
    const commentsResult = await pool.query('DELETE FROM candidate_comments RETURNING *');
    console.log(`   ✅ Deleted ${commentsResult.rowCount} comments\n`);

    // Step 5: Delete candidate edit history (if any)
    console.log('5️⃣ Deleting candidate edit history...');
    const historyResult = await pool.query('DELETE FROM candidate_edit_history RETURNING *');
    console.log(`   ✅ Deleted ${historyResult.rowCount} edit history records\n`);

    // Step 6: Delete job candidate assignments (recruiter assignments)
    console.log('6️⃣ Deleting job candidate assignments...');
    const assignmentsResult = await pool.query('DELETE FROM job_candidate_assignments RETURNING *');
    console.log(`   ✅ Deleted ${assignmentsResult.rowCount} assignments\n`);

    // Step 7: Delete resume analysis logs
    console.log('7️⃣ Deleting resume analysis logs...');
    const logsResult = await pool.query('DELETE FROM resume_analysis_logs RETURNING *');
    console.log(`   ✅ Deleted ${logsResult.rowCount} analysis logs\n`);

    console.log('═══════════════════════════════════════════════════════');
    console.log('✅ CLEANUP COMPLETE!');
    console.log('═══════════════════════════════════════════════════════');
    console.log('\nSummary:');
    console.log(`  • Pipeline stages: ${pipelineResult.rowCount}`);
    console.log(`  • Job applications: ${applicationsResult.rowCount}`);
    console.log(`  • Candidates: ${candidatesResult.rowCount}`);
    console.log(`  • Comments: ${commentsResult.rowCount}`);
    console.log(`  • Edit history: ${historyResult.rowCount}`);
    console.log(`  • Assignments: ${assignmentsResult.rowCount}`);
    console.log(`  • Analysis logs: ${logsResult.rowCount}`);
    console.log('\n✨ You can now test applications with the same emails again!\n');

  } catch (error) {
    console.error('❌ Error during cleanup:', error.message);
    console.error('Error details:', error);
  } finally {
    await pool.end();
  }
}

// Confirmation prompt
console.log('\n⚠️  WARNING: This will delete ALL job applications and candidates!');
console.log('   This action cannot be undone.\n');
console.log('   Press Ctrl+C to cancel, or wait 3 seconds to continue...\n');

setTimeout(() => {
  clearAllApplications();
}, 3000);
