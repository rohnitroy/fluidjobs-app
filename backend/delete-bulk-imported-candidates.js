const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function deleteBulkImportedCandidates() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    console.log('🔍 Finding bulk imported candidates...');
    
    // Get list of bulk imported candidates
    const candidatesResult = await client.query(`
      SELECT candidate_id, full_name, email 
      FROM candidates 
      WHERE source = 'Bulk Import'
      ORDER BY created_at DESC
    `);
    
    const candidates = candidatesResult.rows;
    console.log(`\n📊 Found ${candidates.length} bulk imported candidates:\n`);
    
    if (candidates.length === 0) {
      console.log('✅ No bulk imported candidates to delete.');
      await client.query('ROLLBACK');
      return;
    }
    
    // Show candidates that will be deleted
    candidates.forEach((c, i) => {
      console.log(`${i + 1}. ${c.full_name} (${c.email}) - ID: ${c.candidate_id}`);
    });
    
    console.log('\n⚠️  WARNING: This will delete all the above candidates and their related data!');
    console.log('Press Ctrl+C within 5 seconds to cancel...\n');
    
    // Wait 5 seconds
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    console.log('🗑️  Deleting bulk imported candidates and related data...\n');
    
    const candidateIds = candidates.map(c => c.candidate_id);
    
    // Delete related records first (to avoid foreign key constraints)
    
    // 1. Delete from candidate_pipeline_stages
    const pipelineResult = await client.query(`
      DELETE FROM candidate_pipeline_stages 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${pipelineResult.rowCount} pipeline stage records`);
    
    // 2. Delete from job_candidate_assignments
    const assignmentsResult = await client.query(`
      DELETE FROM job_candidate_assignments 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${assignmentsResult.rowCount} job assignment records`);
    
    // 3. Delete from candidate_recruiter_history
    const recruiterHistoryResult = await client.query(`
      DELETE FROM candidate_recruiter_history 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${recruiterHistoryResult.rowCount} recruiter history records`);
    
    // 4. Delete from candidate_comments
    const commentsResult = await client.query(`
      DELETE FROM candidate_comments 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${commentsResult.rowCount} comment records`);
    
    // 5. Delete from candidate_edit_history
    const editHistoryResult = await client.query(`
      DELETE FROM candidate_edit_history 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${editHistoryResult.rowCount} edit history records`);
    
    // 6. Delete from job_applications
    const applicationsResult = await client.query(`
      DELETE FROM job_applications 
      WHERE candidate_id = ANY($1::text[])
    `, [candidateIds]);
    console.log(`✓ Deleted ${applicationsResult.rowCount} job application records`);
    
    // 7. Finally, delete the candidates themselves
    const candidatesDeleteResult = await client.query(`
      DELETE FROM candidates 
      WHERE source = 'Bulk Import'
    `);
    console.log(`✓ Deleted ${candidatesDeleteResult.rowCount} candidate records`);
    
    await client.query('COMMIT');
    
    console.log('\n✅ Successfully deleted all bulk imported candidates and related data!');
    console.log('You can now re-import with resume links included.\n');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('\n❌ Error deleting bulk imported candidates:', error);
    console.error('Transaction rolled back. No data was deleted.\n');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Run the script
deleteBulkImportedCandidates()
  .then(() => {
    console.log('Script completed.');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Script failed:', error);
    process.exit(1);
  });
