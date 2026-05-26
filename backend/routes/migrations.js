const express = require('express');
const pool = require('../config/database');
const router = express.Router();

// Run migration 041 - Add missing candidate fields
router.post('/run-041', async (req, res) => {
  try {
    console.log('🔄 Running migration 041: Add missing candidate fields...');
    
    // Add current_ctc column
    await pool.query(`
      ALTER TABLE candidates 
      ADD COLUMN IF NOT EXISTS current_ctc DECIMAL(10, 2)
    `);
    console.log('✅ Added current_ctc column');

    // Add last_ctc column
    await pool.query(`
      ALTER TABLE candidates 
      ADD COLUMN IF NOT EXISTS last_ctc DECIMAL(10, 2)
    `);
    console.log('✅ Added last_ctc column');

    // Add last_company column
    await pool.query(`
      ALTER TABLE candidates 
      ADD COLUMN IF NOT EXISTS last_company VARCHAR(255)
    `);
    console.log('✅ Added last_company column');

    // Add currently_employed column
    await pool.query(`
      ALTER TABLE candidates 
      ADD COLUMN IF NOT EXISTS currently_employed BOOLEAN DEFAULT NULL
    `);
    console.log('✅ Added currently_employed column');

    // Add indexes
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_candidates_current_ctc 
      ON candidates(current_ctc)
    `);
    console.log('✅ Added index on current_ctc');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_candidates_currently_employed 
      ON candidates(currently_employed)
    `);
    console.log('✅ Added index on currently_employed');

    // Record migration
    await pool.query(`
      INSERT INTO schema_migrations (migration_name, executed_at) 
      VALUES ('041_add_missing_candidate_fields.sql', NOW()) 
      ON CONFLICT (migration_name) DO NOTHING
    `);
    console.log('✅ Recorded migration in schema_migrations');

    res.json({
      success: true,
      message: 'Migration 041 completed successfully',
      columns_added: [
        'current_ctc',
        'last_ctc',
        'last_company',
        'currently_employed'
      ]
    });

  } catch (error) {
    console.error('❌ Migration failed:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.stack
    });
  }
});

// Check if migration 041 has been run
router.get('/check-041', async (req, res) => {
  try {
    // Check if columns exist
    const result = await pool.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'candidates' 
      AND column_name IN ('current_ctc', 'last_ctc', 'last_company', 'currently_employed')
    `);

    const existingColumns = result.rows.map(r => r.column_name);
    const requiredColumns = ['current_ctc', 'last_ctc', 'last_company', 'currently_employed'];
    const missingColumns = requiredColumns.filter(c => !existingColumns.includes(c));

    res.json({
      success: true,
      migration_needed: missingColumns.length > 0,
      existing_columns: existingColumns,
      missing_columns: missingColumns
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Run migration 044 - Add IP location tracking
router.post('/run-044', async (req, res) => {
  try {
    console.log('🔄 Running migration 044: Add IP location tracking...');

    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS ip_location VARCHAR(255)`);
    console.log('✅ Added ip_location column');

    await pool.query(`ALTER TABLE candidates ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45)`);
    console.log('✅ Added ip_address column');

    // Record migration
    await pool.query(`
      INSERT INTO schema_migrations (migration_name, executed_at) 
      VALUES ('044_add_ip_location_tracking.sql', NOW()) 
      ON CONFLICT (migration_name) DO NOTHING
    `);
    console.log('✅ Recorded migration in schema_migrations');

    res.json({
      success: true,
      message: 'Migration 044 completed successfully',
      columns_added: ['ip_location', 'ip_address']
    });

  } catch (error) {
    console.error('❌ Migration 044 failed:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Run migration - Fix locations array for existing jobs
router.post('/fix-locations', async (req, res) => {
  try {
    console.log('🔄 Running migration: Fix locations array for existing jobs...');

    // Step 1: For jobs where locations is NULL or empty, populate from location column
    const result1 = await pool.query(`
      UPDATE jobs_enhanced 
      SET locations = string_to_array(
        TRIM(
          REGEXP_REPLACE(location, '\s+', ' ', 'g'),
          ' '
        ),
        ','
      )
      WHERE (locations IS NULL OR locations = '{}' OR array_length(locations, 1) IS NULL)
      AND location IS NOT NULL
      AND location != ''
      RETURNING id
    `);
    console.log(`✅ Fixed ${result1.rowCount} jobs from location column`);

    // Step 2: For jobs with empty location, set locations to empty array
    const result2 = await pool.query(`
      UPDATE jobs_enhanced 
      SET locations = '{}'::text[]
      WHERE (locations IS NULL OR locations = '{}' OR array_length(locations, 1) IS NULL)
      AND (location IS NULL OR location = '')
      RETURNING id
    `);
    console.log(`✅ Set empty locations for ${result2.rowCount} jobs`);

    // Step 3: Verify the fix
    const verifyResult = await pool.query(`
      SELECT 
        COUNT(*) as total_jobs, 
        COUNT(CASE WHEN locations IS NOT NULL AND array_length(locations, 1) > 0 THEN 1 END) as jobs_with_locations,
        COUNT(CASE WHEN locations IS NULL OR locations = '{}' THEN 1 END) as jobs_without_locations
      FROM jobs_enhanced
    `);

    const stats = verifyResult.rows[0];

    res.json({
      success: true,
      message: 'Migration: Fix locations array completed successfully',
      jobs_fixed: result1.rowCount + result2.rowCount,
      statistics: {
        total_jobs: parseInt(stats.total_jobs),
        jobs_with_locations: parseInt(stats.jobs_with_locations),
        jobs_without_locations: parseInt(stats.jobs_without_locations)
      }
    });

  } catch (error) {
    console.error('❌ Migration fix-locations failed:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Run migration 045 - Add education_qualifications column
router.post('/run-045', async (req, res) => {
  try {
    console.log('🔄 Running migration 045: Add education_qualifications column...');

    // Step 1: Create the education_qualifications column if it doesn't exist
    await pool.query(`
      ALTER TABLE jobs_enhanced
      ADD COLUMN IF NOT EXISTS education_qualifications TEXT[]
    `);
    console.log('✅ Added education_qualifications column');

    // Step 2: Migrate existing data from education to education_qualifications
    await pool.query(`
      UPDATE jobs_enhanced
      SET education_qualifications = CASE 
        WHEN education IS NOT NULL AND education != '' THEN ARRAY[education]
        ELSE ARRAY[]::TEXT[]
      END
      WHERE education_qualifications IS NULL
    `);
    console.log('✅ Migrated existing education data to education_qualifications');

    // Step 3: Create index for better performance
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_jobs_education_qualifications ON jobs_enhanced USING GIN(education_qualifications)
    `);
    console.log('✅ Created index on education_qualifications');

    // Step 4: Verify the migration
    const verifyResult = await pool.query(`
      SELECT 
        COUNT(*) as total_jobs,
        COUNT(CASE WHEN education_qualifications IS NOT NULL AND array_length(education_qualifications, 1) > 0 THEN 1 END) as jobs_with_qualifications
      FROM jobs_enhanced
    `);

    const stats = verifyResult.rows[0];

    res.json({
      success: true,
      message: 'Migration 045 completed successfully',
      columns_added: ['education_qualifications'],
      statistics: {
        total_jobs: parseInt(stats.total_jobs),
        jobs_with_qualifications: parseInt(stats.jobs_with_qualifications)
      }
    });

  } catch (error) {
    console.error('❌ Migration 045 failed:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Check if migration 045 has been run
router.get('/check-045', async (req, res) => {
  try {
    // Check if column exists
    const result = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns 
      WHERE table_name = 'jobs_enhanced' 
      AND column_name = 'education_qualifications'
    `);

    const columnExists = result.rows.length > 0;

    res.json({
      success: true,
      migration_needed: !columnExists,
      column_exists: columnExists,
      column_info: result.rows[0] || null
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
