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

// PDF Proxy endpoint — serves PDFs from Cloudinary with proper headers
router.get('/pdf-proxy', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) {
      return res.status(400).json({ error: 'url parameter required' });
    }

    // Validate it's a Cloudinary URL
    if (!url.includes('cloudinary.com')) {
      return res.status(400).json({ error: 'Invalid URL - must be a Cloudinary URL' });
    }

    // For Cloudinary raw files, we need to ensure the URL is properly formatted
    // Cloudinary raw URLs should be: https://res.cloudinary.com/{cloud}/raw/upload/{path}.pdf
    let fetchUrl = url;
    
    // If URL doesn't end with .pdf, add it
    if (url.includes('/raw/upload/') && !url.endsWith('.pdf')) {
      fetchUrl = url + '.pdf';
    }

    console.log('[pdf-proxy] Fetching PDF from:', fetchUrl);

    // Fetch the PDF from Cloudinary
    const axios = require('axios');
    const response = await axios.get(fetchUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      headers: {
        'User-Agent': 'FluidJobs-Backend/1.0'
      },
      validateStatus: (status) => status < 500 // Don't throw on 4xx errors
    });

    if (response.status === 401 || response.status === 403) {
      console.error('[pdf-proxy] Cloudinary access denied. Trying alternative URL format...');
      
      // Try alternative: Use Cloudinary's image delivery URL (works for PDFs too)
      // Convert: /raw/upload/ → /image/upload/fl_attachment/
      const altUrl = fetchUrl.replace('/raw/upload/', '/image/upload/fl_attachment/');
      console.log('[pdf-proxy] Trying alternative URL:', altUrl);
      
      try {
        const altResponse = await axios.get(altUrl, {
          responseType: 'arraybuffer',
          timeout: 30000,
          headers: { 'User-Agent': 'FluidJobs-Backend/1.0' },
          validateStatus: (status) => status < 500
        });
        
        if (altResponse.status === 200) {
          console.log('[pdf-proxy] Alternative URL worked!');
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', 'inline');
          res.setHeader('Cache-Control', 'public, max-age=31536000');
          res.setHeader('Content-Length', altResponse.data.length);
          return res.send(Buffer.from(altResponse.data));
        }
      } catch (altErr) {
        console.error('[pdf-proxy] Alternative URL also failed:', altErr.message);
      }
      
      return res.status(403).json({ 
        error: 'PDF access denied', 
        details: 'The PDF file is not publicly accessible. Please check Cloudinary settings or contact support.' 
      });
    }

    if (response.status === 404) {
      console.error('[pdf-proxy] PDF not found at:', fetchUrl);
      return res.status(404).json({ 
        error: 'PDF not found', 
        details: 'The PDF file does not exist at the specified URL.' 
      });
    }

    if (response.status !== 200) {
      console.error('[pdf-proxy] Unexpected status:', response.status);
      return res.status(response.status).json({ 
        error: 'Failed to fetch PDF', 
        details: `Cloudinary returned status ${response.status}` 
      });
    }

    console.log('[pdf-proxy] Successfully fetched PDF, size:', response.data.length, 'bytes');

    // Set proper headers for PDF display
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
    res.setHeader('Content-Length', response.data.length);
    
    // Send the PDF buffer
    res.send(Buffer.from(response.data));
  } catch (error) {
    console.error('[pdf-proxy] Error fetching PDF:', error.message);
    console.error('[pdf-proxy] Error details:', error.response?.status, error.response?.statusText);
    res.status(500).json({ 
      error: 'Failed to load PDF', 
      details: error.message,
      status: error.response?.status
    });
  }
});

module.exports = router;
