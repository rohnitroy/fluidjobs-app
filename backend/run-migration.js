/**
 * Run Database Migration Script
 * Executes migration 035_enhanced_recruiter_tracking.sql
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
        console.log('🔄 Starting migration 035_enhanced_recruiter_tracking.sql...\n');
        
        // Read migration file
        const migrationPath = path.join(__dirname, '..', 'database', 'migrations', '035_enhanced_recruiter_tracking.sql');
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
        
        // Execute migration
        await client.query(migrationSQL);
        
        console.log('✅ Migration completed successfully!\n');
        
        // Verify tables were created
        console.log('🔍 Verifying migration...\n');
        
        const tableCheck = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_name IN ('candidate_recruiter_history', 'candidate_stage_user_assignments')
            ORDER BY table_name
        `);
        
        console.log('📋 Tables created:');
        tableCheck.rows.forEach(row => {
            console.log(`   ✓ ${row.table_name}`);
        });
        
        // Check indexes
        const indexCheck = await client.query(`
            SELECT indexname, tablename 
            FROM pg_indexes 
            WHERE tablename IN ('candidate_recruiter_history', 'candidate_stage_user_assignments')
            ORDER BY tablename, indexname
        `);
        
        console.log('\n📊 Indexes created:');
        indexCheck.rows.forEach(row => {
            console.log(`   ✓ ${row.indexname} on ${row.tablename}`);
        });
        
        // Check new columns in candidate_stage_history
        const columnCheck = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'candidate_stage_history' 
              AND column_name IN (
                'assigned_recruiter_id', 'assigned_recruiter_name', 
                'recruiter_assignment_method', 'stage_assigned_users',
                'previous_recruiter_id', 'previous_recruiter_name',
                'is_recruiter_change'
              )
            ORDER BY column_name
        `);
        
        if (columnCheck.rows.length > 0) {
            console.log('\n📝 New columns in candidate_stage_history:');
            columnCheck.rows.forEach(row => {
                console.log(`   ✓ ${row.column_name} (${row.data_type})`);
            });
        }
        
        console.log('\n✅ Migration verification complete!');
        console.log('🎉 Database is ready for enhanced recruiter tracking!\n');
        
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
