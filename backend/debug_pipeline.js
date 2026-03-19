const pool = require('./config/database');
(async () => {
  try {
    // Find Cloud Engineer job
    const job = await pool.query("SELECT id, title FROM jobs_enhanced WHERE title ILIKE '%Cloud Engineer%' LIMIT 1");
    console.log('Job:', JSON.stringify(job.rows));
    if (!job.rows.length) { console.log('No job found'); process.exit(0); }
    const jobId = job.rows[0].id;

    // Check job_applications
    const apps = await pool.query("SELECT application_id, candidate_id, job_id FROM job_applications WHERE job_id = $1", [jobId]);
    console.log(`job_applications for job ${jobId}:`, JSON.stringify(apps.rows));

    // Check candidate_pipeline_stages
    const stages = await pool.query("SELECT candidate_id, job_id, current_stage FROM candidate_pipeline_stages WHERE job_id = $1", [jobId]);
    console.log(`candidate_pipeline_stages for job ${jobId}:`, JSON.stringify(stages.rows));

    // Check if candidates exist
    if (apps.rows.length > 0) {
      const cand = await pool.query("SELECT candidate_id, full_name FROM candidates WHERE candidate_id = $1", [apps.rows[0].candidate_id]);
      console.log('Candidate lookup:', JSON.stringify(cand.rows));
    }
  } catch(e) {
    console.error('Error:', e.message);
  }
  process.exit(0);
})();
