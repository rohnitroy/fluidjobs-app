#!/usr/bin/env node

const pool = require('../config/database');
require('dotenv').config();

async function verify() {
  try {
    const result = await pool.query('SELECT COUNT(*) as total FROM job_cover_images');
    const categoryResult = await pool.query('SELECT category, COUNT(*) as count FROM job_cover_images GROUP BY category ORDER BY category');
    
    console.log('\n✅ Image Import Verification\n');
    console.log(`Total images in database: ${result.rows[0].total}`);
    console.log('\nBreakdown by category:');
    categoryResult.rows.forEach(row => {
      console.log(`  ${row.category}: ${row.count} images`);
    });
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

verify();
