#!/usr/bin/env node

/**
 * Bulk Import Images Script
 * Imports all images from the local "FLuidJobs AI - Image Deck" folder
 * into Cloudinary and registers them in the database
 */

const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const { uploadToCloudinary } = require('../services/cloudinaryService');
const sharp = require('sharp');
require('dotenv').config();

const IMAGE_DECK_PATH = path.join(__dirname, '../../FLuidJobs AI - Image Deck');
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB Cloudinary limit

async function importImages() {
  console.log('🚀 Starting bulk image import...\n');

  try {
    // Check if image deck folder exists
    if (!fs.existsSync(IMAGE_DECK_PATH)) {
      console.error(`❌ Image deck folder not found at: ${IMAGE_DECK_PATH}`);
      process.exit(1);
    }

    const categories = fs.readdirSync(IMAGE_DECK_PATH);
    console.log(`📁 Found ${categories.length} categories\n`);

    let totalImported = 0;
    let totalSkipped = 0;

    for (const category of categories) {
      const categoryPath = path.join(IMAGE_DECK_PATH, category);
      
      // Skip if not a directory
      if (!fs.statSync(categoryPath).isDirectory()) continue;

      console.log(`📂 Processing category: ${category}`);

      const files = fs.readdirSync(categoryPath);
      const imageFiles = files.filter(f => /\.(jpg|jpeg|png|webp|gif)$/i.test(f));

      console.log(`   Found ${imageFiles.length} images`);

      for (const file of imageFiles) {
        try {
          const filePath = path.join(categoryPath, file);
          let fileBuffer = fs.readFileSync(filePath);
          const fileSize = fileBuffer.length;

          console.log(`   ⏳ Uploading: ${file} (${(fileSize / 1024 / 1024).toFixed(2)}MB)...`);

          // Compress if file is too large
          if (fileSize > MAX_FILE_SIZE) {
            console.log(`   🔧 Compressing (too large for Cloudinary)...`);
            fileBuffer = await sharp(filePath)
              .resize(1920, 1080, { fit: 'inside', withoutEnlargement: true })
              .jpeg({ quality: 75, progressive: true })
              .toBuffer();
            console.log(`   ✨ Compressed to ${(fileBuffer.length / 1024 / 1024).toFixed(2)}MB`);
          }

          // Upload to Cloudinary
          const cloudUrl = await uploadToCloudinary(
            fileBuffer,
            'job-images',
            file,
            'image'
          );

          // Insert into database
          const result = await pool.query(
            `INSERT INTO job_cover_images (image_url, source, category, tags, uploaded_by)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT DO NOTHING
             RETURNING id`,
            [cloudUrl, 'external-imported', category, [], null]
          );

          if (result.rows.length > 0) {
            console.log(`   ✅ Imported: ${file} (ID: ${result.rows[0].id})`);
            totalImported++;
          } else {
            console.log(`   ⏭️  Skipped: ${file} (already exists)`);
            totalSkipped++;
          }
        } catch (err) {
          console.error(`   ❌ Error importing ${file}:`, err.message);
        }
      }

      console.log('');
    }

    console.log(`\n✨ Import complete!`);
    console.log(`   ✅ Imported: ${totalImported}`);
    console.log(`   ⏭️  Skipped: ${totalSkipped}`);
    console.log(`   📊 Total: ${totalImported + totalSkipped}`);

    process.exit(0);
  } catch (err) {
    console.error('❌ Fatal error:', err);
    process.exit(1);
  }
}

importImages();
