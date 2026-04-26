require('dotenv').config();
const Minio = require('minio');
const https = require('https');
const cloudinary = require('cloudinary').v2;
const sharp = require('sharp');
const { Pool } = require('pg');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw',
  api_key: process.env.CLOUDINARY_API_KEY || '995257156513724',
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

const minioClient = new Minio.Client({
  endPoint: 's3.fluidjobs.ai', port: 9002, useSSL: true,
  accessKey: process.env.MINIO_ACCESS_KEY || 'admin',
  secretKey: process.env.MINIO_SECRET_KEY || 'Fluidbucket@2026',
  transportAgent: new https.Agent({ rejectUnauthorized: false })
});

const MINIO_BUCKET = 'fluidjobsai';
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });
const MAX_SIZE = 9 * 1024 * 1024; // 9MB limit (under Cloudinary 10MB)

function downloadFromMinio(objectPath) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    minioClient.getObject(MINIO_BUCKET, objectPath, (err, stream) => {
      if (err) return reject(err);
      stream.on('data', c => chunks.push(c));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  });
}

async function compressIfNeeded(buffer) {
  if (buffer.length <= MAX_SIZE) return buffer;
  console.log('    Compressing ' + (buffer.length/1024/1024).toFixed(1) + 'MB -> target <9MB...');
  // Resize to max 1920px wide and compress to JPEG quality 80
  const compressed = await sharp(buffer)
    .resize({ width: 1920, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  console.log('    Compressed to ' + (compressed.length/1024/1024).toFixed(1) + 'MB');
  return compressed;
}

function uploadToCloudinary(buffer, filename, folder) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'fluidjobs/' + folder, resource_type: 'image', overwrite: false },
      (err, result) => err ? reject(err) : resolve(result.secure_url)
    );
    stream.end(buffer);
  });
}

function extractObjectPath(url) {
  if (!url) return null;
  if (url.startsWith('http')) {
    try {
      const u = new URL(url);
      return decodeURIComponent(u.pathname.slice(1)).replace(new RegExp('^' + MINIO_BUCKET + '/'), '');
    } catch(e) { return null; }
  }
  return url;
}

async function migrate() {
  console.log('Starting MinIO -> Cloudinary migration...');
  const client = await pool.connect();
  try {
    const images = await client.query('SELECT id, image_url, category FROM job_cover_images ORDER BY id');
    console.log('Found ' + images.rows.length + ' images');
    
    let migrated = 0, skipped = 0, failed = 0;
    const urlMap = {};
    
    for (const img of images.rows) {
      if (!img.image_url) { skipped++; continue; }
      if (img.image_url.includes('cloudinary.com')) {
        console.log('  [' + img.id + '] Already Cloudinary, skip');
        urlMap[img.image_url] = img.image_url;
        skipped++; continue;
      }
      
      const objPath = extractObjectPath(img.image_url);
      if (!objPath) { console.log('  [' + img.id + '] Cannot parse URL'); failed++; continue; }
      
      try {
        console.log('  [' + img.id + '] Downloading: ' + objPath.slice(0, 70));
        let buffer = await downloadFromMinio(objPath);
        buffer = await compressIfNeeded(buffer);
        
        const filename = objPath.split('/').pop() || ('img_' + img.id + '.jpg');
        const folder = 'job-images/' + (img.category || 'General').replace(/\s+/g, '-');
        const newUrl = await uploadToCloudinary(buffer, filename, folder);
        await client.query('UPDATE job_cover_images SET image_url = $1 WHERE id = $2', [newUrl, img.id]);
        
        urlMap[img.image_url] = newUrl;
        urlMap['https://s3.fluidjobs.ai:9002/' + MINIO_BUCKET + '/' + objPath] = newUrl;
        urlMap['https://s3.fluidjobs.ai:9002/' + MINIO_BUCKET + '/' + encodeURIComponent(objPath).replace(/%2F/g, '/')] = newUrl;
        
        console.log('  [' + img.id + '] Done: ' + newUrl.slice(0, 70));
        migrated++;
        await new Promise(r => setTimeout(r, 200));
      } catch(err) {
        console.error('  [' + img.id + '] FAILED: ' + err.message);
        failed++;
      }
    }
    
    console.log('\nUpdating jobs_enhanced.selected_image...');
    const jobs = await client.query("SELECT id, selected_image FROM jobs_enhanced WHERE selected_image IS NOT NULL AND selected_image != ''");
    let jobsUpdated = 0;
    for (const job of jobs.rows) {
      if (job.selected_image.includes('cloudinary.com')) continue;
      let newUrl = urlMap[job.selected_image] || urlMap[decodeURIComponent(job.selected_image)];
      if (!newUrl) {
        const match = Object.entries(urlMap).find(([old]) => {
          const oldFile = decodeURIComponent(old.split('/').pop() || '');
          const jobFile = decodeURIComponent(job.selected_image.split('/').pop() || '');
          return oldFile && jobFile && oldFile === jobFile;
        });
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
    
    console.log('\n=== Summary ===');
    console.log('Migrated: ' + migrated + ' | Skipped: ' + skipped + ' | Failed: ' + failed + ' | Jobs updated: ' + jobsUpdated);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => { console.error('Fatal:', err); process.exit(1); });
