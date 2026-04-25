/**
 * migrate-images-to-cloudinary.js
 * Run this ON THE VPS where MinIO data is stored at /mnt/data/fluidjobsai/
 * 
 * node migrate-images-to-cloudinary.js
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const { Pool } = require('pg');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw',
  api_key: process.env.CLOUDINARY_API_KEY || '995257156513724',
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
});

// MinIO data directory on VPS
const MINIO_DATA_DIR = process.env.MINIO_DATA_DIR || '/mnt/data/fluidjobsai';
const MINIO_BUCKET = 'fluidjobsai';

function getLocalPath(objectPath) {
  // objectPath can be:
  // - full URL: https://s3.fluidjobs.ai:9002/fluidjobsai/FLuidJobs AI - Image Deck/...
  // - object path: FLuidJobs AI - Image Deck/Management/photo.jpg
  let relPath = objectPath;
  if (relPath.startsWith('http')) {
    try {
      const u = new URL(relPath);
      relPath = decodeURIComponent(u.pathname.slice(1)).replace(new RegExp('^' + MINIO_BUCKET + '/'), '');
    } catch(e) {
      relPath = relPath.replace(/^https?:\/\/[^/]+\/[^/]+\//, '');
    }
  }
  return path.join(MINIO_DATA_DIR, relPath);
}

async function uploadFileToCloudinary(filePath, folder) {
  const buffer = fs.readFileSync(filePath);
  const filename = path.basename(filePath);
  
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

async function migrate() {
  console.log('Starting MinIO -> Cloudinary image migration...');
  console.log('MinIO data dir:', MINIO_DATA_DIR);
  console.log('Cloudinary cloud:', process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw');
  
  const client = await pool.connect();
  
  try {
    const imagesResult = await client.query(
      'SELECT id, image_url, category FROM job_cover_images ORDER BY id'
    );
    console.log('\nFound ' + imagesResult.rows.length + ' images in job_cover_images');
    
    let migrated = 0, skipped = 0, failed = 0;
    const urlMap = {};
    
    for (const img of imagesResult.rows) {
      const oldUrl = img.image_url;
      
      if (!oldUrl) { skipped++; continue; }
      if (oldUrl.includes('cloudinary.com')) {
        console.log('  [' + img.id + '] Already on Cloudinary, skipping');
        skipped++;
        continue;
      }
      
      const localPath = getLocalPath(oldUrl);
      
      if (!fs.existsSync(localPath)) {
        console.log('  [' + img.id + '] File not found: ' + localPath);
        failed++;
        continue;
      }
      
      try {
        const category = img.category || 'General';
        const folder = 'job-images/' + category.replace(/\s+/g, '-');
        
        console.log('  [' + img.id + '] Uploading: ' + path.basename(localPath));
        const newUrl = await uploadFileToCloudinary(localPath, folder);
        
        await client.query('UPDATE job_cover_images SET image_url = $1 WHERE id = $2', [newUrl, img.id]);
        urlMap[oldUrl] = newUrl;
        
        // Also map the full MinIO URL version
        const fullMinioUrl = 'https://s3.fluidjobs.ai:9002/' + MINIO_BUCKET + '/' + oldUrl;
        urlMap[fullMinioUrl] = newUrl;
        const encodedUrl = 'https://s3.fluidjobs.ai:9002/' + MINIO_BUCKET + '/' + encodeURIComponent(oldUrl).replace(/%2F/g, '/');
        urlMap[encodedUrl] = newUrl;
        
        console.log('  [' + img.id + '] Done: ' + newUrl.slice(0, 70));
        migrated++;
        await new Promise(r => setTimeout(r, 150));
      } catch (err) {
        console.error('  [' + img.id + '] Failed: ' + err.message);
        failed++;
      }
    }
    
    // Update jobs_enhanced.selected_image
    console.log('\nUpdating jobs_enhanced.selected_image...');
    const jobsResult = await client.query(
      "SELECT id, selected_image FROM jobs_enhanced WHERE selected_image IS NOT NULL AND selected_image != ''"
    );
    
    let jobsUpdated = 0;
    for (const job of jobsResult.rows) {
      if (job.selected_image.includes('cloudinary.com')) continue;
      
      // Try exact match first
      let newUrl = urlMap[job.selected_image];
      
      // Try decoded/encoded variants
      if (!newUrl) {
        const decoded = decodeURIComponent(job.selected_image);
        newUrl = urlMap[decoded];
      }
      if (!newUrl) {
        // Try partial path match
        const match = Object.entries(urlMap).find(([old]) => 
          job.selected_image.includes(encodeURIComponent(old.split('/').pop())) ||
          job.selected_image.includes(old.split('/').pop())
        );
        if (match) newUrl = match[1];
      }
      
      if (newUrl) {
        await client.query('UPDATE jobs_enhanced SET selected_image = $1 WHERE id = $2', [newUrl, job.id]);
        console.log('  Job ' + job.id + ': updated');
        jobsUpdated++;
      } else {
        console.log('  Job ' + job.id + ': no mapping for ' + job.selected_image.slice(0, 60));
      }
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('Migration Summary:');
    console.log('  Migrated: ' + migrated);
    console.log('  Skipped:  ' + skipped);
    console.log('  Failed:   ' + failed);
    console.log('  Jobs updated: ' + jobsUpdated);
    console.log('='.repeat(50));
    
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => { console.error('Fatal:', err); process.exit(1); });
