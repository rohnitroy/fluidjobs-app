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
  return `https://s3.fluidjobs.ai:9002/${MINIO_BUCKET}/${objectName}`;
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

module.exports = router;
