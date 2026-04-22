const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Minio = require('minio');
const https = require('https');
require('dotenv').config();

// MinIO Configuration - uses Render env vars (s3.fluidjobs.ai:9002, bucket: fluidjobsai)
const minioClient = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || 's3.fluidjobs.ai',
  port: parseInt(process.env.MINIO_PORT || '9002'),
  useSSL: process.env.MINIO_USE_SSL !== 'false',
  accessKey: process.env.MINIO_ACCESS_KEY || 'admin',
  secretKey: process.env.MINIO_SECRET_KEY || 'Fluid@bucket2026',
  transportAgent: new https.Agent({ rejectUnauthorized: false })
});

const MINIO_BUCKET = process.env.MINIO_BUCKET || 'fluidjobsai';
const MINIO_PUBLIC_URL = process.env.MINIO_PUBLIC_URL || 'https://s3.fluidjobs.ai:9002';

// Create uploads directories (local fallback)
const uploadsDir = path.join(__dirname, '../uploads');
const jobAttachmentsDir = path.join(uploadsDir, 'job-attachments');
if (!fs.existsSync(jobAttachmentsDir)) {
  fs.mkdirSync(jobAttachmentsDir, { recursive: true });
}

console.log('MinIO config: endpoint=' + (process.env.MINIO_ENDPOINT || 's3.fluidjobs.ai') + ' port=' + (process.env.MINIO_PORT || '9002') + ' bucket=' + MINIO_BUCKET);

// Multer disk storage for VPS
const multerStorage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, jobAttachmentsDir); },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: multerStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only images and PDFs allowed'));
    }
  }
});

async function uploadToGCS(file, folder = 'uploads') {
  const fileName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  const objectName = `${folder}/${fileName}`;
  const fileBuffer = file.buffer || fs.readFileSync(file.path);
  await minioClient.putObject(MINIO_BUCKET, objectName, fileBuffer, fileBuffer.length, { 'Content-Type': file.mimetype });
  const publicUrl = `${MINIO_PUBLIC_URL}/${MINIO_BUCKET}/${objectName}`;
  console.log('File uploaded to MinIO:', publicUrl);
  return publicUrl;
}

async function uploadJobPDF(file, jobId, jobTitle) {
  const fileName = `JD_${jobTitle.replace(/\s+/g, '_')}_${Date.now()}.pdf`;
  const objectName = `job-descriptions/${fileName}`;
  const fileBuffer = file.buffer || fs.readFileSync(file.path);
  await minioClient.putObject(MINIO_BUCKET, objectName, fileBuffer, fileBuffer.length, { 'Content-Type': 'application/pdf' });
  const publicUrl = `${MINIO_PUBLIC_URL}/${MINIO_BUCKET}/${objectName}`;
  console.log('Job PDF uploaded to MinIO:', publicUrl);
  return { publicUrl, fileName };
}

async function uploadToLocal(file, folder = 'uploads') {
  const fileName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  const objectName = `${folder}/${fileName}`;
  const fileBuffer = file.buffer || fs.readFileSync(file.path);
  await minioClient.putObject(MINIO_BUCKET, objectName, fileBuffer, fileBuffer.length, { 'Content-Type': file.mimetype });
  const publicUrl = `${MINIO_PUBLIC_URL}/${MINIO_BUCKET}/${objectName}`;
  console.log('File uploaded to MinIO:', publicUrl);
  return publicUrl;
}

module.exports = { minioClient, MINIO_BUCKET, upload, uploadToGCS, uploadJobPDF, uploadToLocal };
