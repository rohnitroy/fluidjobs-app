const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const { uploadResume, uploadProfileImage, uploadJobImage, uploadJobPDF, healthCheck } = require('../services/cloudinaryService');

// Memory storage — files go straight to Cloudinary, never touch disk
const memStorage = multer.memoryStorage();

const uploadResumeMiddleware = multer({
  storage: memStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf|doc|docx/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF, DOC, DOCX files are allowed'));
  }
});

const uploadImageMiddleware = multer({
  storage: memStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only JPEG, PNG, GIF, WebP images are allowed'));
  }
});

const uploadPdfMiddleware = multer({
  storage: memStorage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /pdf/.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Only PDF files are allowed'));
  }
});

// Upload resume
router.post('/resume', uploadResumeMiddleware.single('resume'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadResume(req.file);
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Resume upload error:', error);
    res.status(500).json({ error: 'Upload failed: ' + error.message });
  }
});

// Upload profile image
router.post('/profile-image', uploadImageMiddleware.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadProfileImage(req.file);
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Profile image upload error:', error);
    res.status(500).json({ error: 'Upload failed: ' + error.message });
  }
});

// Upload job image
router.post('/job-image', uploadImageMiddleware.single('jobImage'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadJobImage(req.file);
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Job image upload error:', error);
    res.status(500).json({ error: 'Upload failed: ' + error.message });
  }
});

// Upload job description PDF
router.post('/job-pdf', uploadPdfMiddleware.single('jdFile'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const fileUrl = await uploadJobPDF(req.file);
    res.json({ success: true, fileUrl, fileName: req.file.originalname });
  } catch (error) {
    console.error('Job PDF upload error:', error);
    res.status(500).json({ error: 'Upload failed: ' + error.message });
  }
});

// Cloudinary health check (replaces MinIO health check)
router.get('/health', async (req, res) => {
  const result = await healthCheck();
  res.json({ provider: 'cloudinary', ...result });
});

// Legacy presigned-url endpoint — Cloudinary URLs are already public, just return the URL
router.get('/presigned-url', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url param required' });
  // Cloudinary URLs are already publicly accessible — return as-is
  res.json({ success: true, url });
});

module.exports = router;
