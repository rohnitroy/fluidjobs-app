const pool = require('./config/database');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runMigration() {
  try {
    const migrationFile = path.join(__dirname, '../database/migrations/045_add_multiple_education_qualifications.sql');
    const sql = fs.readFileSync(migrationFile, 'utf8');
    
    console.log('🔄 Running migration: 045_add_multiple_education_qualifications.sql');
    await pool.query(sql);
    console.log('✅ Migration completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  }
}

runMigration();
