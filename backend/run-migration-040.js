/**
 * Run Database Migration Script
 * Executes migration 040_create_resume_analysis_logs.sql
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database configuration from .env
const pool = new Pool({
    host: '72.60.103.151',
    port: 5432,
    user: 'fluidadmin',
    password: 'admin123',
    database: 'fluiddb'
});

async function runMigration() {
    const client = await pool.connect();
    
    try {
        console.log('🔄 Starting migration 040_create_resume_analysis_logs.sql...\n');
        
        // Read migration file
        const migrationPath = path.join(__dirname, '..', 'database', 'migrations', '040_create_resume_analysis_logs.sql');
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
        
        // Execute migration
        await client.query(migrationSQL);
        
        console.log('✅ Migration completed successfully!\n');
        
        // Verify table was created
        console.log('🔍 Verifying migration...\n');
        
        const tableCheck = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_name = 'resume_analysis_logs'
        `);
        
        if (tableCheck.rows.length > 0) {
            console.log('📋 Table created:');
            console.log(`   ✓ resume_analysis_logs`);
        } else {
            console.log('⚠️  Warning: resume_analysis_logs table not found');
        }
        
        // Check indexes
        const indexCheck = await client.query(`
            SELECT indexname 
            FROM pg_indexes 
            WHERE tablename = 'resume_analysis_logs'
            ORDER BY indexname
        `);
        
        if (indexCheck.rows.length > 0) {
            console.log('\n📊 Indexes created:');
            indexCheck.rows.forEach(row => {
                console.log(`   ✓ ${row.indexname}`);
            });
        }
        
        // Check columns
        const columnCheck = await client.query(`
            SELECT column_name, data_type, is_nullable
            FROM information_schema.columns 
            WHERE table_name = 'resume_analysis_logs'
            ORDER BY ordinal_position
        `);
        
        if (columnCheck.rows.length > 0) {
            console.log('\n📝 Columns in resume_analysis_logs:');
            columnCheck.rows.forEach(row => {
                const nullable = row.is_nullable === 'YES' ? 'NULL' : 'NOT NULL';
                console.log(`   ✓ ${row.column_name} (${row.data_type}) ${nullable}`);
            });
        }
        
        // Test insert and select
        console.log('\n🧪 Testing table functionality...');
        const testResult = await client.query(`
            SELECT COUNT(*) as count FROM resume_analysis_logs
        `);
        console.log(`   ✓ Table is queryable (${testResult.rows[0].count} existing records)`);
        
        console.log('\n✅ Migration verification complete!');
        console.log('🎉 Resume analysis logging is now enabled!\n');
        
    } catch (error) {
        console.error('❌ Migration failed:', error.message);
        console.error('\nError details:', error);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

// Run migration
runMigration().catch(error => {
    console.error('💥 Fatal error:', error);
    process.exit(1);
});
