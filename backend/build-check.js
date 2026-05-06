/**
 * Build Check Script
 * Validates backend code syntax and dependencies
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🔨 Starting Build Check...\n');
console.log('='.repeat(60));

let errors = 0;
let warnings = 0;

// Check 1: Verify Node.js version
console.log('\n📦 Checking Node.js version...');
try {
    const nodeVersion = process.version;
    const majorVersion = parseInt(nodeVersion.split('.')[0].substring(1));
    
    if (majorVersion >= 16) {
        console.log(`✅ Node.js ${nodeVersion} (meets requirement: >=16.0.0)`);
    } else {
        console.log(`❌ Node.js ${nodeVersion} (requires: >=16.0.0)`);
        errors++;
    }
} catch (error) {
    console.log(`❌ Failed to check Node.js version: ${error.message}`);
    errors++;
}

// Check 2: Verify package.json exists
console.log('\n📄 Checking package.json...');
const packageJsonPath = path.join(__dirname, 'package.json');
if (fs.existsSync(packageJsonPath)) {
    console.log('✅ package.json exists');
    
    try {
        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
        
        // Check required dependencies
        const requiredDeps = ['express', 'pg', 'multer', 'csv-parser', 'xlsx', 'dotenv'];
        const missingDeps = requiredDeps.filter(dep => !packageJson.dependencies || !packageJson.dependencies[dep]);
        
        if (missingDeps.length === 0) {
            console.log('✅ All required dependencies present');
        } else {
            console.log(`❌ Missing dependencies: ${missingDeps.join(', ')}`);
            errors++;
        }
    } catch (error) {
        console.log(`❌ Failed to parse package.json: ${error.message}`);
        errors++;
    }
} else {
    console.log('❌ package.json not found');
    errors++;
}

// Check 3: Verify node_modules exists
console.log('\n📚 Checking node_modules...');
const nodeModulesPath = path.join(__dirname, 'node_modules');
if (fs.existsSync(nodeModulesPath)) {
    console.log('✅ node_modules directory exists');
} else {
    console.log('⚠️  node_modules not found - run "npm install"');
    warnings++;
}

// Check 4: Verify critical files exist
console.log('\n📁 Checking critical files...');
const criticalFiles = [
    'server.js',
    'routes/bulkImport.js',
    'utils/candidateIdGenerator.js',
    'config/database.js',
    'middleware/auth.js'
];

criticalFiles.forEach(file => {
    const filePath = path.join(__dirname, file);
    if (fs.existsSync(filePath)) {
        console.log(`✅ ${file}`);
    } else {
        console.log(`❌ ${file} not found`);
        errors++;
    }
});

// Check 5: Syntax check for bulkImport.js
console.log('\n🔍 Checking bulkImport.js syntax...');
try {
    const bulkImportPath = path.join(__dirname, 'routes', 'bulkImport.js');
    require(bulkImportPath);
    console.log('✅ bulkImport.js syntax is valid');
} catch (error) {
    console.log(`❌ Syntax error in bulkImport.js: ${error.message}`);
    errors++;
}

// Check 6: Syntax check for candidateIdGenerator.js
console.log('\n🔍 Checking candidateIdGenerator.js syntax...');
try {
    const generatorPath = path.join(__dirname, 'utils', 'candidateIdGenerator.js');
    const generator = require(generatorPath);
    
    if (typeof generator.generateBulkImportCandidateId === 'function') {
        console.log('✅ candidateIdGenerator.js syntax is valid');
        
        // Test the function
        const testId = generator.generateBulkImportCandidateId('Software Engineer');
        if (/^FLC-\d{2}-[A-Z]{2}-\d+$/.test(testId)) {
            console.log(`✅ Generated test ID: ${testId}`);
        } else {
            console.log(`⚠️  Generated ID format unexpected: ${testId}`);
            warnings++;
        }
    } else {
        console.log('❌ generateBulkImportCandidateId function not found');
        errors++;
    }
} catch (error) {
    console.log(`❌ Error in candidateIdGenerator.js: ${error.message}`);
    errors++;
}

// Check 7: Verify migration files
console.log('\n📝 Checking migration files...');
const migrationFiles = [
    '../database/migrations/042_fix_bulk_import_constraints.sql',
    '../database/migrations/043_create_candidate_pipeline_stages.sql'
];

migrationFiles.forEach(file => {
    const filePath = path.join(__dirname, file);
    if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        if (content.length > 0) {
            console.log(`✅ ${path.basename(file)} (${content.length} bytes)`);
        } else {
            console.log(`⚠️  ${path.basename(file)} is empty`);
            warnings++;
        }
    } else {
        console.log(`❌ ${path.basename(file)} not found`);
        errors++;
    }
});

// Check 8: Verify database config
console.log('\n🗄️  Checking database configuration...');
try {
    const dbConfig = require('./config/database');
    console.log('✅ Database configuration loaded');
} catch (error) {
    console.log(`❌ Database configuration error: ${error.message}`);
    errors++;
}

// Check 9: Code quality checks
console.log('\n🎨 Running code quality checks...');
try {
    const bulkImportPath = path.join(__dirname, 'routes', 'bulkImport.js');
    const content = fs.readFileSync(bulkImportPath, 'utf8');
    
    // Check for validation functions
    const validationFunctions = [
        'validateEmail',
        'validatePhone',
        'validateName',
        'validateUrl',
        'validateGender',
        'validateMaritalStatus',
        'validateRow'
    ];
    
    const missingValidations = validationFunctions.filter(fn => !content.includes(fn));
    
    if (missingValidations.length === 0) {
        console.log('✅ All validation functions present');
    } else {
        console.log(`⚠️  Missing validation functions: ${missingValidations.join(', ')}`);
        warnings++;
    }
    
    // Check for error handling
    if (content.includes('try {') && content.includes('catch')) {
        console.log('✅ Error handling implemented');
    } else {
        console.log('⚠️  Error handling may be incomplete');
        warnings++;
    }
    
    // Check for duplicate detection
    if (content.includes('SELECT candidate_id FROM public.candidates WHERE LOWER(email)')) {
        console.log('✅ Duplicate email detection implemented');
    } else {
        console.log('❌ Duplicate email detection missing');
        errors++;
    }
    
} catch (error) {
    console.log(`❌ Code quality check failed: ${error.message}`);
    errors++;
}

// Summary
console.log('\n' + '='.repeat(60));
console.log('\n📊 Build Check Summary:\n');

if (errors === 0 && warnings === 0) {
    console.log('🎉 Build check passed! No errors or warnings.\n');
    process.exit(0);
} else {
    if (errors > 0) {
        console.log(`❌ Errors: ${errors}`);
    }
    if (warnings > 0) {
        console.log(`⚠️  Warnings: ${warnings}`);
    }
    console.log();
    
    if (errors > 0) {
        console.log('❌ Build check failed. Please fix the errors above.\n');
        process.exit(1);
    } else {
        console.log('⚠️  Build check passed with warnings.\n');
        process.exit(0);
    }
}
