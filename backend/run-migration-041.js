const pool = require('./config/database');
const fs = require('fs');
const path = require('path');

async function runMigration041() {
  try {
    console.log('🔄 Running migration 041: Add missing candidate fields...');
    
    const migrationPath = path.join(__dirname, '../database/migrations/041_add_missing_candidate_fields.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    await pool.query(sql);
    
    console.log('✅ Migration 041 completed successfully!');
    
    // Record in schema_migrations
    await pool.query(
      `INSERT INTO schema_migrations (migration_name, executed_at) 
       VALUES ($1, NOW()) 
       ON CONFLICT (migration_name) DO NOTHING`,
      ['041_add_missing_candidate_fields.sql']
    );
    
    console.log('✅ Migration recorded in schema_migrations');
    
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    console.error('Error details:', error);
  } finally {
    await pool.end();
  }
}

runMigration041();
