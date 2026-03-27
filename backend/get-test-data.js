/**
 * Get Test Data - Find valid IDs for testing
 */

const { Pool } = require('pg');

const pool = new Pool({
    host: '72.60.103.151',
    port: 5432,
    user: 'fluidadmin',
    password: 'admin123',
    database: 'fluiddb'
});

async function getTestData() {
    const client = await pool.connect();
    
    try {
        console.log('🔍 Finding test data...\n');
        
        // Get admin user
        const adminUser = await client.query(`
            SELECT id, email, name, role 
            FROM users 
            WHERE role IN ('SuperAdmin', 'Admin', 'superadmin', 'admin')
            LIMIT 1
        `);
        
        if (adminUser.rows.length > 0) {
            console.log('👤 Admin User:');
            console.log(`   Email: ${adminUser.rows[0].email}`);
            console.log(`   Name: ${adminUser.rows[0].name}`);
            console.log(`   Role: ${adminUser.rows[0].role}`);
            console.log(`   ID: ${adminUser.rows[0].id}\n`);
        }
        
        // Get recruiter user
        const recruiterUser = await client.query(`
            SELECT id, email, name, role 
            FROM users 
            WHERE role IN ('Recruiter', 'recruiter')
            LIMIT 1
        `);
        
        if (recruiterUser.rows.length > 0) {
            console.log('👤 Recruiter User:');
            console.log(`   Email: ${recruiterUser.rows[0].email}`);
            console.log(`   Name: ${recruiterUser.rows[0].name}`);
            console.log(`   Role: ${recruiterUser.rows[0].role}`);
            console.log(`   ID: ${recruiterUser.rows[0].id}\n`);
        }
        
        // Get a job
        const job = await client.query(`
            SELECT id, title, status 
            FROM jobs_enhanced 
            WHERE status = 'Open'
            LIMIT 1
        `);
        
        if (job.rows.length > 0) {
            console.log('💼 Job:');
            console.log(`   Title: ${job.rows[0].title}`);
            console.log(`   Status: ${job.rows[0].status}`);
            console.log(`   ID: ${job.rows[0].id}\n`);
        }
        
        // Get a candidate
        const candidate = await client.query(`
            SELECT candidate_id, full_name, email 
            FROM candidates 
            LIMIT 1
        `);
        
        if (candidate.rows.length > 0) {
            console.log('👨‍💼 Candidate:');
            console.log(`   Name: ${candidate.rows[0].full_name}`);
            console.log(`   Email: ${candidate.rows[0].email}`);
            console.log(`   ID: ${candidate.rows[0].candidate_id}\n`);
        }
        
        console.log('✅ Test data retrieved!\n');
        console.log('📝 Update backend/test-recruiter-api.js with these values:');
        console.log(`
const TEST_USER = {
    email: '${adminUser.rows[0]?.email || 'admin@example.com'}',
    password: 'YOUR_PASSWORD_HERE'  // You need to know the password
};

const TEST_DATA = {
    jobId: ${job.rows[0]?.id || 1},
    candidateId: '${candidate.rows[0]?.candidate_id || 'test-candidate'}',
    recruiterId: ${recruiterUser.rows[0]?.id || 2},
    recruiterName: '${recruiterUser.rows[0]?.name || 'Test Recruiter'}',
    recruiterRole: 'Recruiter'
};
        `);
        
    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        client.release();
        await pool.end();
    }
}

getTestData();
