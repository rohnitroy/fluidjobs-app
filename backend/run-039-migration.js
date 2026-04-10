/**
 * Run Migration 039: Add missing permissions
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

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
        console.log('🔄 Running migration 039_add_missing_permissions.sql...\n');

        const migrationPath = path.join(__dirname, '..', 'database', 'migrations', '039_add_missing_permissions.sql');
        const sql = fs.readFileSync(migrationPath, 'utf8');

        await client.query(sql);
        console.log('✅ Migration executed.\n');

        // Verify permissions count
        const perms = await client.query('SELECT COUNT(*) FROM permissions');
        console.log(`📋 Total permissions in DB: ${perms.rows[0].count}`);

        // Show all permissions grouped by category
        const list = await client.query('SELECT category, name FROM permissions ORDER BY category, name');
        const grouped = {};
        list.rows.forEach(r => {
            if (!grouped[r.category]) grouped[r.category] = [];
            grouped[r.category].push(r.name);
        });
        console.log('\n📊 Permissions by category:');
        Object.entries(grouped).forEach(([cat, names]) => {
            console.log(`\n  ${cat}:`);
            names.forEach(n => console.log(`    ✓ ${n}`));
        });

        // Show role_permissions counts
        const roleCounts = await client.query(
            'SELECT role, COUNT(*) as count FROM role_permissions GROUP BY role ORDER BY role'
        );
        console.log('\n👥 Role permission counts:');
        roleCounts.rows.forEach(r => console.log(`  ${r.role}: ${r.count} permissions`));

        console.log('\n🎉 Migration 039 complete!\n');
    } catch (err) {
        console.error('❌ Migration failed:', err.message);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

runMigration();
