const pool = require('./config/database');
(async () => {
  try {
    // Backfill: insert pipeline stage for every job_application that doesn't have one
    const result = await pool.query(`
      INSERT INTO candidate_pipeline_stages (job_id, candidate_id, current_stage, stage_history, updated_at)
      SELECT 
        ja.job_id,
        ja.candidate_id,
        'Applied',
        '[{"fromStage":"Applied","toStage":"Applied","timestamp":"${new Date().toISOString()}","changedBy":"System","reason":"Backfill from existing application"}]'::jsonb,
        NOW()
      FROM job_applications ja
      WHERE NOT EXISTS (
        SELECT 1 FROM candidate_pipeline_stages cps 
        WHERE cps.job_id = ja.job_id AND cps.candidate_id = ja.candidate_id
      )
      ON CONFLICT (job_id, candidate_id) DO NOTHING
      RETURNING candidate_id, job_id
    `);
    console.log(`✅ Backfilled ${result.rowCount} candidates into pipeline stages`);
    
    // Show counts
    const counts = await pool.query(`
      SELECT job_id, COUNT(*) as count 
      FROM candidate_pipeline_stages 
      GROUP BY job_id 
      ORDER BY count DESC LIMIT 10
    `);
    console.log('Pipeline counts per job:', JSON.stringify(counts.rows));
  } catch(e) {
    console.error('Error:', e.message);
  }
  process.exit(0);
})();
