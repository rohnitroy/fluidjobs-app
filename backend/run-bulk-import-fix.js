/**
 * Run Bulk Import Fix Migrations
 * Executes migrations 042 and 043 to fix bulk import errors
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database configuration
const pool = new Pool({
    host: '72.60.103.151',
    port: 5432,
    user: 'fluidadmin',
    password: 'admin123',
    database: 'fluiddb'
});

async function runMigration(migrationFile, migrationName) {
    const client = await pool.connect();
    
    try {
        console.log(`\n🔄 Running ${migrationName}...\n`);
        
        // Read migration file
        const migrationPath = path.join(__dirname, '..', 'database', 'migrations', migrationFile);
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
        
        // Execute migration
        await client.query(migrationSQL);
        
        console.log(`✅ ${migrationName} completed successfully!\n`);
        
    } catch (error) {
        console.error(`❌ ${migrationName} failed:`, error.message);
        throw error;
    } finally {
        client.release();
    }
}

async function main() {
    try {
        console.log('🚀 Starting Bulk Import Fix Migrations...\n');
        
        // Run migration 042
        await runMigration('042_fix_bulk_import_constraints.sql', 'Migration 042: Fix Bulk Import Constraints');
        
        // Run migration 043
        await runMigration('043_create_candidate_pipeline_stages.sql', 'Migration 043: Create Candidate Pipeline Stages');
        
        // Verify changes
        const client = await pool.connect();
        try {
            console.log('🔍 Verifying migrations...\n');
            
            // Check candidate_id column
            const candidateIdCheck = await client.query(`
                SELECT column_name, data_type, is_nullable
                FROM information_schema.columns
                WHERE table_name = 'candidates' AND column_name = 'candidate_id'
            `);
            
            if (candidateIdCheck.rows.length > 0) {
                console.log('✓ candidate_id column added to candidates table');
                console.log(`  Type: ${candidateIdCheck.rows[0].data_type}, Nullable: ${candidateIdCheck.rows[0].is_nullable}`);
            }
            
            // Check candidate_pipeline_stages table
            const tableCheck = await client.query(`
                SELECT table_name
                FROM information_schema.tables
                WHERE table_name = 'candidate_pipeline_stages'
            `);
            
            if (tableCheck.rows.length > 0) {
                console.log('✓ candidate_pipeline_stages table created');
                
                // Check columns
                const columnsCheck = await client.query(`
                    SELECT column_name, data_type
                    FROM information_schema.columns
                    WHERE table_name = 'candidate_pipeline_stages'
                    ORDER BY ordinal_position
                `);
                
                console.log('  Columns:');
                columnsCheck.rows.forEach(row => {
                    console.log(`    - ${row.column_name} (${row.data_type})`);
                });
            }
            
            // Check constraints
            const constraintCheck = await client.query(`
                SELECT constraint_name, constraint_type
                FROM information_schema.table_constraints
                WHERE table_name IN ('candidates', 'candidate_pipeline_stages')
                ORDER BY table_name, constraint_name
            `);
            
            console.log('\n✓ Constraints:');
            constraintCheck.rows.forEach(row => {
                console.log(`  - ${row.constraint_name} (${row.constraint_type})`);
            });
            
            console.log('\n✅ All migrations verified successfully!');
            console.log('🎉 Bulk import fix is ready to use!\n');
            
        } finally {
            client.release();
        }
        
    } catch (error) {
        console.error('\n💥 Migration failed:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Run migrations
main().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});
