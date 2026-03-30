const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function runMigration037() {
  const client = await pool.connect();
  try {
    console.log('🔄 Running migration 037_add_soft_delete.sql...');
    
    const migrationPath = path.join(__dirname, '../database/migrations/037_add_soft_delete.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    await client.query(sql);
    
    console.log('✅ Migration 037 completed successfully!');
  } catch (error) {
    console.error('❌ Migration 037 failed:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration037().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
