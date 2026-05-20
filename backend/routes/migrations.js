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

module.exports = router;
