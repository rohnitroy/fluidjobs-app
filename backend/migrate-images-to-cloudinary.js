/**
 * migrate-images-to-cloudinary.js
 * 
 * Migrates job cover images from MinIO to Cloudinary.
 * 
 * What it does:
 * 1. Reads all images from job_cover_images table
 * 2. Downloads each image from MinIO (via s3.fluidjobs.ai:9002)
 * 3. Uploads to Cloudinary
 * 4. Updates job_cover_images.image_url with new Cloudinary URL
 * 5. Updates jobs_enhanced.selected_image where it matches old MinIO URLs
 * 
 * Run from backend directory: node migrate-images-to-cloudinary.js
 */

require('dotenv').config();
const axios = require('axios');
const cloudinary = require('cloudinary').v2;
const { Pool } = require('pg');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw',
  api_key: process.env.CLOUDINARY_API_KEY || '995257156513724',
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
});

const MINIO_BASE_URL = 'https://s3.fluidjobs.ai:9002/fluidjobsai';

async function uploadBufferToCloudinary(buffer, filename, folder) {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `fluidjobs/${folder}`,
        public_id: `${Date.now()}-${filename.replace(/[^a-zA-Z0-9.-]/g, '_').replace(/\.[^.]+$/, '')}`,
        resource_type: 'image',
        overwrite: false
      },
      (error, result) => {
        if (error) reject(error);
        else resolve(result.secure_url);
      }
    );
    uploadStream.end(buffer);
  });
}

async function downloadFromMinIO(objectPath) {
  // objectPath can be:
  // - full URL: https://s3.fluidjobs.ai:9002/fluidjobsai/FLuidJobs AI - Image Deck/...
  // - object path: FLuidJobs AI - Image Deck/Management/photo.jpg
  let url;
  if (objectPath.startsWith('http')) {
    url = objectPath;
  } else {
    url = `${MINIO_BASE_URL}/${encodeURIComponent(objectPath).replace(/%2F/g, '/')}`;
  }
  
  const response = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 30000,
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  return Buffer.from(response.data);
}

async function migrate() {
  console.log(' Starting MinIO  Cloudinary image migration...');
  console.log('Cloudinary cloud:', process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw');
  
  const client = await pool.connect();
  
  try {
    // 1. Get all images from job_cover_images
    const imagesResult = await client.query(
      `SELECT id, image_url, category, source FROM job_cover_images ORDER BY id`
    );
    
    console.log(`\nFound ${imagesResult.rows.length} images in job_cover_images table`);
    
    let migrated = 0;
    let skipped = 0;
    let failed = 0;
    const urlMap = {}; // old URL -> new Cloudinary URL
    
    for (const img of imagesResult.rows) {
      const oldUrl = img.image_url;
      
      // Skip if already a Cloudinary URL
      if (oldUrl && oldUrl.includes('cloudinary.com')) {
        console.log(`    [${img.id}] Already on Cloudinary, skipping`);
        skipped++;
        continue;
      }
      
      // Skip if null/empty
      if (!oldUrl) {
        console.log(`    [${img.id}] No URL, skipping`);
        skipped++;
        continue;
      }
      
      try {
        console.log(`   [${img.id}] Downloading: ${oldUrl.slice(0, 80)}...`);
        const buffer = await downloadFromMinIO(oldUrl);
        
        const filename = oldUrl.split('/').pop() || `image_${img.id}.jpg`;
        const folder = img.category ? `job-images/${img.category.replace(/\s+/g, '-')}` : 'job-images';
        
        console.log(`   [${img.id}] Uploading to Cloudinary...`);
        const newUrl = await uploadBufferToCloudinary(buffer, filename, folder);
        
        // Update in database
        await client.query(
          'UPDATE job_cover_images SET image_url = $1 WHERE id = $2',
          [newUrl, img.id]
        );
        
        urlMap[oldUrl] = newUrl;
        console.log(`   [${img.id}] Migrated: ${newUrl.slice(0, 80)}`);
        migrated++;
        
        // Small delay to avoid rate limiting
        await new Promise(r => setTimeout(r, 200));
        
      } catch (err) {
        console.error(`   [${img.id}] Failed: ${err.message}`);
        failed++;
      }
    }
    
    // 2. Update jobs_enhanced.selected_image where it matches old MinIO URLs
    console.log('\n Updating jobs_enhanced.selected_image...');
    const jobsResult = await client.query(
      `SELECT id, selected_image FROM jobs_enhanced WHERE selected_image IS NOT NULL AND selected_image != ''`
    );
    
    let jobsUpdated = 0;
    for (const job of jobsResult.rows) {
      const oldUrl = job.selected_image;
      
      // Skip if already Cloudinary
      if (oldUrl.includes('cloudinary.com')) continue;
      
      // Check if we have a mapping for this URL
      const newUrl = urlMap[oldUrl];
      if (newUrl) {
        await client.query(
          'UPDATE jobs_enhanced SET selected_image = $1 WHERE id = $2',
          [newUrl, job.id]
        );
        console.log(`   Job ${job.id}: updated selected_image`);
        jobsUpdated++;
      } else {
        // Try to find by partial match (MinIO URL vs object path)
        const matchingEntry = Object.entries(urlMap).find(([old]) => 
          oldUrl.includes(old) || old.includes(oldUrl)
        );
        if (matchingEntry) {
          await client.query(
            'UPDATE jobs_enhanced SET selected_image = $1 WHERE id = $2',
            [matchingEntry[1], job.id]
          );
          console.log(`   Job ${job.id}: updated selected_image (partial match)`);
          jobsUpdated++;
        } else {
          console.log(`    Job ${job.id}: no mapping found for ${oldUrl.slice(0, 60)}`);
        }
      }
    }
    
    // 3. Also update cover_image_id references in jobs_enhanced
    console.log('\n Updating jobs_enhanced.cover_image_id references...');
    const coverResult = await client.query(
      `SELECT je.id, je.cover_image_id, jci.image_url 
       FROM jobs_enhanced je
       JOIN job_cover_images jci ON jci.id = je.cover_image_id
       WHERE je.cover_image_id IS NOT NULL`
    );
    console.log(`  Found ${coverResult.rows.length} jobs with cover_image_id (URLs already updated in job_cover_images)`);
    
    console.log('\n' + '='.repeat(60));
    console.log('Migration Summary:');
    console.log(`   Migrated: ${migrated}`);
    console.log(`    Skipped:  ${skipped}`);
    console.log(`   Failed:   ${failed}`);
    console.log(`   Jobs updated: ${jobsUpdated}`);
    console.log('='.repeat(60));
    
    if (failed > 0) {
      console.log('\n  Some images failed to migrate. Check the errors above.');
      console.log('You can re-run this script — already-migrated images will be skipped.');
    } else {
      console.log('\n Migration complete! All images are now on Cloudinary.');
    }
    
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
