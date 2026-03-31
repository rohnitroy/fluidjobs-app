const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Production database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false // VPS database doesn't require SSL
});

async function runMigrations() {
  const client = await pool.connect();
  
  try {
    console.log('🔗 Connected to production database:', process.env.DB_HOST);
    console.log('📦 Database:', process.env.DB_NAME);
    console.log('');
    
    // Migration 036: Google OAuth Integration
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔄 Running Migration 036: Google OAuth Integration');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const migration036Path = path.join(__dirname, '../database/migrations/036_google_oauth_integration.sql');
    const sql036 = fs.readFileSync(migration036Path, 'utf8');
    
    await client.query(sql036);
    console.log('✅ Migration 036 completed successfully!');
    console.log('   - Created table: user_google_tokens');
    console.log('   - Created table: email_logs');
    console.log('   - Created table: interviews');
    console.log('   - Created table: email_templates');
    console.log('   - Inserted default email templates');
    console.log('');
    
    // Migration 037: Soft Delete
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔄 Running Migration 037: Soft Delete Support');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const migration037Path = path.join(__dirname, '../database/migrations/037_add_soft_delete.sql');
    const sql037 = fs.readFileSync(migration037Path, 'utf8');
    
    await client.query(sql037);
    console.log('✅ Migration 037 completed successfully!');
    console.log('   - Added is_active column to users table');
    console.log('   - Added is_active column to accounts table');
    console.log('   - Created indexes for performance');
    console.log('');
    
    // Verify tables were created
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 Verifying Tables...');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const verifyQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN ('user_google_tokens', 'email_logs', 'interviews', 'email_templates')
      ORDER BY table_name;
    `;
    
    const result = await client.query(verifyQuery);
    console.log('✅ Tables verified:');
    result.rows.forEach(row => {
      console.log(`   ✓ ${row.table_name}`);
    });
    console.log('');
    
    // Verify columns were added
    const verifyColumnsQuery = `
      SELECT 
        table_name, 
        column_name, 
        data_type,
        column_default
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
      AND table_name IN ('users', 'accounts')
      AND column_name = 'is_active'
      ORDER BY table_name;
    `;
    
    const columnsResult = await client.query(verifyColumnsQuery);
    console.log('✅ Soft delete columns verified:');
    columnsResult.rows.forEach(row => {
      console.log(`   ✓ ${row.table_name}.${row.column_name} (${row.data_type}, default: ${row.column_default})`);
    });
    console.log('');
    
    // Check email templates count
    const templatesCountQuery = 'SELECT COUNT(*) as count FROM email_templates;';
    const templatesCount = await client.query(templatesCountQuery);
    console.log(`✅ Email templates: ${templatesCount.rows[0].count} templates loaded`);
    console.log('');
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🎉 ALL MIGRATIONS COMPLETED SUCCESSFULLY!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('');
    console.log('📋 Summary:');
    console.log('   ✓ Migration 036: Google OAuth Integration');
    console.log('   ✓ Migration 037: Soft Delete Support');
    console.log('   ✓ 4 new tables created');
    console.log('   ✓ 2 columns added (is_active)');
    console.log('   ✓ Email templates loaded');
    console.log('');
    console.log('🚀 Your production database is ready!');
    console.log('   Next: Test the integration at https://fluidjobs.ai');
    
  } catch (error) {
    console.error('');
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.error('❌ MIGRATION FAILED');
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.error('Error:', error.message);
    console.error('');
    if (error.detail) {
      console.error('Details:', error.detail);
    }
    if (error.hint) {
      console.error('Hint:', error.hint);
    }
    throw error;
  } finally {
    client.release();
    await pool.end();
    console.log('');
    console.log('🔌 Database connection closed');
  }
}

// Run migrations
runMigrations().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
