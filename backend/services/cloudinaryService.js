/**
 * Cloudinary Storage Service
 * Replaces MinIO for all file uploads.
 * Supports: resumes (PDFs), profile images, job images, job description PDFs
 */

const cloudinary = require('cloudinary').v2;

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw',
  api_key: process.env.CLOUDINARY_API_KEY || '995257156513724',
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

console.log('Cloudinary configured: cloud=' + (process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw'));

/**
 * Upload a file buffer to Cloudinary
 * @param {Buffer} buffer - File buffer
 * @param {string} folder - Cloudinary folder (e.g. 'resumes', 'profile-images')
 * @param {string} originalName - Original filename
 * @param {string} resourceType - 'raw' for PDFs/docs, 'image' for images, 'auto' for auto-detect
 * @returns {Promise<string>} - Secure URL
 */
async function uploadToCloudinary(buffer, folder, originalName, resourceType = 'auto') {
  const safe = originalName.replace(/[^a-zA-Z0-9.-]/g, '_');
  const fileExtension = safe.split('.').pop().toLowerCase();
  const publicId = `${folder}/${Date.now()}-${safe.replace(/\.[^.]+$/, '')}`;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: `fluidjobs/${folder}`,
        public_id: `${Date.now()}-${safe.replace(/\.[^.]+$/, '')}`,
        resource_type: resourceType,
        use_filename: true,
        unique_filename: true,
        overwrite: false,
        access_mode: 'public', // CRITICAL: Make files publicly accessible
        type: 'upload', // Use 'upload' type for public access
        // For PDFs — add flags for better delivery
        ...(resourceType === 'raw' && { 
          format: fileExtension,
          flags: 'attachment' // Force download instead of inline display
        })
      },
      (error, result) => {
        if (error) {
          console.error('[Cloudinary] Upload error:', error.message);
          reject(error);
        } else {
          // For raw files (PDFs), construct a proper delivery URL
          let finalUrl = result.secure_url;
          
          // If it's a PDF, ensure the URL includes the .pdf extension
          if (resourceType === 'raw' && fileExtension === 'pdf') {
            // Cloudinary raw URLs need the file extension in the public_id
            // Format: https://res.cloudinary.com/{cloud}/raw/upload/{folder}/{public_id}.pdf
            if (!finalUrl.endsWith('.pdf')) {
              finalUrl = finalUrl + '.pdf';
            }
          }
          
          console.log('[Cloudinary] Uploaded:', finalUrl);
          resolve(finalUrl);
        }
      }
    );
    uploadStream.end(buffer);
  });
}

/**
 * Upload a resume/CV PDF
 */
async function uploadResume(file) {
  return uploadToCloudinary(file.buffer, 'resumes', file.originalname, 'raw');
}

/**
 * Upload a CV from job application
 */
async function uploadApplicationCV(file) {
  return uploadToCloudinary(file.buffer, 'applications', file.originalname, 'raw');
}

/**
 * Upload a profile image
 */
async function uploadProfileImage(file) {
  return uploadToCloudinary(file.buffer, 'profile-images', file.originalname, 'image');
}

/**
 * Upload a job cover image
 */
async function uploadJobImage(file) {
  return uploadToCloudinary(file.buffer, 'job-images', file.originalname, 'image');
}

/**
 * Upload a job description PDF
 */
async function uploadJobPDF(file) {
  return uploadToCloudinary(file.buffer, 'job-descriptions', file.originalname, 'raw');
}

/**
 * Health check — verify Cloudinary is configured
 */
async function healthCheck() {
  try {
    const result = await cloudinary.api.ping();
    return { ok: true, status: result.status };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  cloudinary,
  uploadToCloudinary,
  uploadResume,
  uploadApplicationCV,
  uploadProfileImage,
  uploadJobImage,
  uploadJobPDF,
  healthCheck
};
