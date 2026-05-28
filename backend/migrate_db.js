require('dotenv').config();
const pool = require('./config/database');

async function migrate() {
  try {
    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS job_profile VARCHAR(255)`);
    console.log("Added job_profile");
  } catch(e) { console.error(e.message); }
  
  try {
    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS referred_by VARCHAR(255)`);
    console.log("Added referred_by");
  } catch(e) { console.error(e.message); }

  try {
    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS resume_link TEXT`);
    console.log("Added resume_link");
  } catch(e) { console.error(e.message); }
  
  try {
    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS source VARCHAR(255)`);
    console.log("Added source");
  } catch(e) { console.error(e.message); }

  process.exit(0);
}

migrate();
