const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const { minioClient, MINIO_BUCKET } = require('../config/storage');

// Memory storage — files go straight to MinIO, never touch disk
const memStorage = multer.memoryStorage();

const uploadResume = multer({
  storage: memStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf|doc|docx/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF, DOC, DOCX files are allowed'));
  }
});

const uploadImage = multer({
  storage: memStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only JPEG, PNG, GIF, WebP images are allowed'));
  }
});

async function uploadToMinio(file, folder) {
  const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const objectName = `${folder}/${Date.now()}-${safeName}`;
  await minioClient.putObject(MINIO_BUCKET, objectName, file.buffer, file.buffer.length, { 'Content-Type': file.mimetype });
  const minioPublicUrl = process.env.MINIO_PUBLIC_URL || 'https://s3.fluidjobs.ai:9002';
  return `${minioPublicUrl}/${MINIO_BUCKET}/${objectName}`;
}

// Upload resume
router.post('/resume', uploadResume.single('resume'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadToMinio(req.file, 'resumes');
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Resume upload error:', error);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// Upload profile image
router.post('/profile-image', uploadImage.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadToMinio(req.file, 'profile-images');
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Profile image upload error:', error);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// GET /api/upload/presigned-url?url=<full-minio-url>
// Returns a short-lived presigned URL for any private MinIO object
router.get('/presigned-url', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'url param required' });

    // Extract object name from full URL
    let objectName;
    try {
      const parsed = new URL(url);
      objectName = decodeURIComponent(parsed.pathname.slice(1)).replace(new RegExp(`^${MINIO_BUCKET}/`), '');
    } catch {
      return res.status(400).json({ error: 'Invalid url' });
    }

    let signed = await minioClient.presignedGetObject(MINIO_BUCKET, objectName, 60 * 60); // 1 hour

    // Replace internal MinIO host with public-facing URL so browser can access it
    const publicBase = process.env.MINIO_PUBLIC_URL || 'https://s3.fluidjobs.ai:9002';
    try {
      const signedParsed = new URL(signed);
      const publicParsed = new URL(publicBase);
      signedParsed.hostname = publicParsed.hostname;
      signedParsed.port = publicParsed.port;
      signedParsed.protocol = publicParsed.protocol;
      signed = signedParsed.toString();
    } catch (_) {}

    res.json({ success: true, url: signed });
  } catch (error) {
    console.error('Presigned URL error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
