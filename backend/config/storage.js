const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

// Create uploads directories (local fallback)
const uploadsDir = path.join(__dirname, '../uploads');
['profile-images', 'resumes', 'job-descriptions', 'applications', 'job-attachments', 'temp'].forEach(folder => {
  const dir = path.join(uploadsDir, folder);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

console.log('Local storage configured for fallback uploads');

// Multer disk storage for local filesystem
const multerStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const jobAttachmentsDir = path.join(uploadsDir, 'job-attachments');
    cb(null, jobAttachmentsDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: multerStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only images and PDFs allowed'));
    }
  }
});

/**
 * Upload file to local filesystem (fallback for profile images)
 * @param {Object} file - Multer file object
 * @param {string} folder - Subfolder name (e.g., 'profile-images', 'resumes')
 * @returns {Promise<string>} - Public URL path
 */
async function uploadToLocal(file, folder = 'uploads') {
  const uploadDir = path.join(__dirname, '../uploads', folder);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  
  const safe = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
  const filename = Date.now() + '-' + safe;
  const filepath = path.join(uploadDir, filename);
  
  // Write buffer to file
  const fileBuffer = file.buffer || fs.readFileSync(file.path);
  fs.writeFileSync(filepath, fileBuffer);
  
  console.log('File uploaded to local storage:', `/uploads/${folder}/${filename}`);
  return `/uploads/${folder}/${filename}`;
}

/**
 * Legacy function - now just calls uploadToLocal
 * Kept for backward compatibility
 */
async function uploadToGCS(file, folder = 'uploads') {
  return uploadToLocal(file, folder);
}

/**
 * Legacy function - now just calls uploadToLocal
 * Kept for backward compatibility
 */
async function uploadJobPDF(file, jobId, jobTitle) {
  const url = await uploadToLocal(file, 'job-descriptions');
  const filename = path.basename(url);
  return { publicUrl: url, fileName: filename };
}

module.exports = { upload, uploadToGCS, uploadJobPDF, uploadToLocal };
