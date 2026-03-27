/**
 * Test Script for Enhanced Recruiter Assignment System
 * Run: node backend/test-recruiter-api.js
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';
let authToken = '';

// Test credentials - UPDATE THESE
const TEST_USER = {
    email: 'admin@example.com',
    password: 'admin123'
};

const TEST_DATA = {
    jobId: 1,
    candidateId: 'test-candidate-123',
    recruiterId: 2,
    recruiterName: 'Test Recruiter',
    recruiterRole: 'Recruiter'
};

// Helper function to make authenticated requests
async function apiCall(method, endpoint, data = null) {
    try {
        const config = {
            method,
            url: `${BASE_URL}${endpoint}`,
            headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {},
            ...(data && { data })
        };
        const response = await axios(config);
        return { success: true, data: response.data };
    } catch (error) {
        return { 
            success: false, 
            error: error.response?.data || error.message 
        };
    }
}

// Test functions
async function testLogin() {
    console.log('\n🔐 Testing Login...');
    const result = await apiCall('post', '/auth/login', TEST_USER);
    if (result.success && result.data.token) {
        authToken = result.data.token;
        console.log('✅ Login successful');
        return true;
    }
    console.log('❌ Login failed:', result.error);
    return false;
}

async function testAssignRecruiter() {
    console.log('\n👤 Testing Recruiter Assignment...');
    const result = await apiCall('post', '/pipeline-stages/assign-recruiter', {
        jobId: TEST_DATA.jobId,
        candidateId: TEST_DATA.candidateId,
        recruiterId: TEST_DATA.recruiterId,
        recruiterName: TEST_DATA.recruiterName,
        recruiterRole: TEST_DATA.recruiterRole,
        assignmentMethod: 'admin'
    });
    
    if (result.success) {
        console.log('✅ Recruiter assigned successfully');
        console.log('   Previous recruiter:', result.data.previousRecruiter || 'None');
        return true;
    }
    console.log('❌ Recruiter assignment failed:', result.error);
    return false;
}

async function testGetRecruiter() {
    console.log('\n📋 Testing Get Current Recruiter...');
    const result = await apiCall('get', `/pipeline-stages/recruiter/${TEST_DATA.jobId}/${TEST_DATA.candidateId}`);
    
    if (result.success) {
        console.log('✅ Current recruiter retrieved');
        console.log('   Recruiter:', result.data.recruiter);
        return true;
    }
    console.log('❌ Get recruiter failed:', result.error);
    return false;
}

async function testGetRecruiterHistory() {
    console.log('\n📜 Testing Get Recruiter History...');
    const result = await apiCall('get', `/pipeline-stages/recruiter-history/${TEST_DATA.jobId}/${TEST_DATA.candidateId}`);
    
    if (result.success) {
        console.log('✅ Recruiter history retrieved');
        console.log(`   History entries: ${result.data.history.length}`);
        result.data.history.forEach((entry, i) => {
            console.log(`   ${i + 1}. ${entry.recruiter_name} (${entry.assignment_method}) - ${new Date(entry.assigned_at).toLocaleString()}`);
        });
        return true;
    }
    console.log('❌ Get recruiter history failed:', result.error);
    return false;
}

async function testCheckAccess() {
    console.log('\n🔒 Testing Access Control...');
    const result = await apiCall('post', '/pipeline-stages/check-access', {
        jobId: TEST_DATA.jobId,
        candidateId: TEST_DATA.candidateId,
        currentStage: 'Applied'
    });
    
    if (result.success) {
        console.log('✅ Access check completed');
        console.log('   Can act:', result.data.canAct);
        console.log('   Reason:', result.data.reason);
        return true;
    }
    console.log('❌ Access check failed:', result.error);
    return false;
}

async function testStageUpdate() {
    console.log('\n🔄 Testing Stage Update with Access Control...');
    const result = await apiCall('post', '/pipeline-stages/update', {
        jobId: TEST_DATA.jobId,
        candidateId: TEST_DATA.candidateId,
        newStage: 'Screening',
        reason: 'Moving to screening for initial review',
        updatedBy: 'Test Admin'
    });
    
    if (result.success) {
        console.log('✅ Stage updated successfully');
        console.log('   New stage:', result.data.stage);
        console.log('   Recruiter assigned:', result.data.recruiterAssigned);
        return true;
    }
    console.log('❌ Stage update failed:', result.error);
    return false;
}

async function testStageAssignments() {
    console.log('\n👥 Testing Get Stage Assignments...');
    const result = await apiCall('get', `/pipeline-stages/stage-assignments/${TEST_DATA.jobId}/${TEST_DATA.candidateId}`);
    
    if (result.success) {
        console.log('✅ Stage assignments retrieved');
        console.log(`   Assignment entries: ${result.data.assignments.length}`);
        result.data.assignments.forEach((entry, i) => {
            console.log(`   ${i + 1}. ${entry.stage_name}: ${entry.assigned_user_names.join(', ')}`);
        });
        return true;
    }
    console.log('❌ Get stage assignments failed:', result.error);
    return false;
}

// Run all tests
async function runTests() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  Enhanced Recruiter Assignment System - API Tests');
    console.log('═══════════════════════════════════════════════════════════');
    
    const loginSuccess = await testLogin();
    if (!loginSuccess) {
        console.log('\n❌ Cannot proceed without authentication');
        return;
    }
    
    await testAssignRecruiter();
    await testGetRecruiter();
    await testGetRecruiterHistory();
    await testCheckAccess();
    await testStageUpdate();
    await testStageAssignments();
    
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  Tests Complete');
    console.log('═══════════════════════════════════════════════════════════\n');
}

// Run tests
runTests().catch(error => {
    console.error('\n💥 Test suite failed:', error);
    process.exit(1);
});
