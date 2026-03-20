const express = require('express');
const router = express.Router();
const multer = require('multer');
const axios = require('axios');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const pool = require('../config/database');
const { minioClient, MINIO_BUCKET } = require('../config/storage');
const { authenticateToken } = require('../middleware/auth');

// Configure multer for temp storage before MinIO upload
const upload = multer({
  dest: path.join(__dirname, '../uploads/temp/'),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Ensure temp directory exists
const tempDir = path.join(__dirname, '../uploads/temp/');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const UNSPLASH_ACCESS_KEY = process.env.UNSPLASH_ACCESS_KEY || '';

async function getPresignedUrl(objectName) {
  try {
    return await minioClient.presignedGetObject(MINIO_BUCKET, objectName, 24 * 60 * 60);
  } catch (err) {
    console.error('Error generating presigned URL:', err);
    return null;
  }
}

// GET /api/job-images/list
router.get('/list', async (req, res) => {
  try {
    const { category, search, account_id } = req.query;
    // Default to 200 so all images load at once — the library is small enough
    const limit = parseInt(req.query.limit) || 200;
    const offset = parseInt(req.query.offset) || 0;
    const { exclude_job_id } = req.query;
    const excludeId = exclude_job_id ? parseInt(exclude_job_id) : null;

    // Determine used image IDs:
    // Fetch all jobs with their cover_image_id and selected_image, then match in JS
    // to handle URL-encoding mismatches (%20 vs space, %26 vs &, etc.)
    const usedParams = [];
    let jobsFilter = '';
    if (account_id) {
      usedParams.push(parseInt(account_id));
      jobsFilter = 'AND account_id = $' + usedParams.length;
    }
    if (excludeId) {
      usedParams.push(excludeId);
      jobsFilter += ' AND id != $' + usedParams.length;
    }

    const jobsResult = await pool.query(
      `SELECT cover_image_id, selected_image FROM jobs_enhanced WHERE 1=1 ${jobsFilter}`,
      usedParams
    );

    // Also fetch all image_url paths to match against selected_image
    const allImagesResult = await pool.query('SELECT id, image_url FROM job_cover_images');
    const imageUrlMap = allImagesResult.rows; // [{ id, image_url }]

    const usedImageIds = new Set();
    jobsResult.rows.forEach(function(job) {
      // Method 1: direct FK
      if (job.cover_image_id) {
        usedImageIds.add(job.cover_image_id);
        return;
      }
      // Method 2: match selected_image URL against image_url path
      // selected_image is a full URL like: https://host/bucket/path%20with%20spaces/file.jpg?sig=...
      // image_url is the object path like: path with spaces/file.jpg
      // We URL-decode selected_image and check if it contains image_url as substring
      if (job.selected_image) {
        let decoded;
        try { decoded = decodeURIComponent(job.selected_image); } catch(e) { decoded = job.selected_image; }
        for (var i = 0; i < imageUrlMap.length; i++) {
          if (decoded.indexOf(imageUrlMap[i].image_url) !== -1) {
            usedImageIds.add(imageUrlMap[i].id);
            break;
          }
        }
      }
    });

    // Build image query with conditions
    const imgParams = [];
    let conditions = '';

    if (category) {
      imgParams.push(category);
      conditions += ' AND category = $' + imgParams.length;
    }

    if (search) {
      imgParams.push('%' + search + '%');
      conditions += ' AND (category ILIKE $' + imgParams.length + ' OR $' + imgParams.length + ' = ANY(tags))';
    }

    imgParams.push(limit);
    const limitIdx = imgParams.length;
    imgParams.push(offset);
    const offsetIdx = imgParams.length;

    // Sort: used images first, then by created_at DESC
    const query = 'SELECT * FROM job_cover_images WHERE 1=1' + conditions +
      ' ORDER BY created_at DESC LIMIT $' + limitIdx + ' OFFSET $' + offsetIdx;

    const result = await pool.query(query, imgParams);

    // Generate secure URLs and attach is_used flag
    const images = await Promise.all(result.rows.map(async function(img) {
      let finalUrl = img.image_url;
      if (!finalUrl.startsWith('http')) {
        finalUrl = await getPresignedUrl(img.image_url) || img.image_url;
      }
      return Object.assign({}, img, {
        secure_url: finalUrl,
        is_used: usedImageIds.has(img.id)
      });
    }));

    // Sort in JS: used images bubble to top, then by created_at desc
    images.sort(function(a, b) {
      if (a.is_used && !b.is_used) return -1;
      if (!a.is_used && b.is_used) return 1;
      return 0;
    });

    res.json({ success: true, images: images });
  } catch (error) {
    console.error('Error fetching job images from DB:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/job-images/debug-used — temporary debug endpoint
router.get('/debug-used', async (req, res) => {
  try {
    const { account_id } = req.query;
    const jobsResult = await pool.query(
      `SELECT id, title, cover_image_id, LEFT(selected_image, 120) as selected_image_preview
       FROM jobs_enhanced
       WHERE status NOT IN ('rejected','deleted')
       ${account_id ? 'AND account_id = ' + parseInt(account_id) : ''}
       ORDER BY id DESC LIMIT 20`
    );
    const imagesResult = await pool.query(
      `SELECT id, LEFT(image_url, 120) as image_url, source, category FROM job_cover_images ORDER BY id DESC LIMIT 30`
    );
    res.json({ jobs: jobsResult.rows, images: imagesResult.rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/job-images/search-external
router.get('/search-external', async (req, res) => {
  try {
    const { query, per_page = 20 } = req.query;

    if (!UNSPLASH_ACCESS_KEY) {
      return res.status(503).json({ success: false, error: 'External image search is not configured.' });
    }

    if (!query) {
      return res.json({ success: true, images: [] });
    }

    const response = await axios.get('https://api.unsplash.com/search/photos', {
      params: { query, per_page, orientation: 'landscape' },
      headers: { Authorization: 'Client-ID ' + UNSPLASH_ACCESS_KEY }
    });

    const images = response.data.results.map(function(img) {
      return {
        id: img.id,
        url: img.urls.regular,
        thumbnail: img.urls.small,
        author: img.user.name,
        source: 'unsplash'
      };
    });

    res.json({ success: true, images: images });
  } catch (error) {
    console.error('Error searching external images:', error && error.response && error.response.data || error.message);
    res.status(500).json({ success: false, error: 'Failed to search external images' });
  }
});

// POST /api/job-images/import-external
router.post('/import-external', authenticateToken, async (req, res) => {
  try {
    const { externalUrl, category, tags } = req.body;

    const response = await axios.get(externalUrl, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(response.data, 'binary');

    const filename = 'imported_' + crypto.randomBytes(4).toString('hex') + '_' + Date.now() + '.jpg';
    const objectName = 'FLuidJobs AI - Image Deck/' + (category || 'Imported') + '/' + filename;

    await minioClient.putObject(MINIO_BUCKET, objectName, buffer, buffer.length, {
      'Content-Type': response.headers['content-type'] || 'image/jpeg'
    });

    const dbResult = await pool.query(
      'INSERT INTO job_cover_images (image_url, source, category, tags, uploaded_by) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [objectName, 'external-imported', category || 'Imported', tags || [], req.user && req.user.id || null]
    );

    const secureUrl = await getPresignedUrl(objectName);

    res.json({
      success: true,
      image: Object.assign({}, dbResult.rows[0], { secure_url: secureUrl }),
      message: 'External image imported successfully'
    });
  } catch (error) {
    console.error('Error importing external image:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/job-images/upload
router.post('/upload', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    if (!['Admin', 'SuperAdmin', 'HR'].includes(req.user && req.user.role)) {
      return res.status(403).json({ success: false, error: 'Unauthorized to upload images' });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, error: 'No image file provided' });
    }

    const { category, tags } = req.body;
    let parsedTags = [];
    try { parsedTags = tags ? JSON.parse(tags) : []; } catch (e) { parsedTags = []; }

    const filename = 'uploaded_' + crypto.randomBytes(4).toString('hex') + '_' + Date.now() + path.extname(file.originalname);
    const objectName = 'FLuidJobs AI - Image Deck/' + (category || 'Custom') + '/' + filename;

    await minioClient.fPutObject(MINIO_BUCKET, objectName, file.path, {
      'Content-Type': file.mimetype
    });

    fs.unlinkSync(file.path);

    const dbResult = await pool.query(
      'INSERT INTO job_cover_images (image_url, source, category, tags, uploaded_by) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [objectName, 'uploaded', category || 'Custom', parsedTags, req.user && req.user.id]
    );

    const secureUrl = await getPresignedUrl(objectName);

    res.json({
      success: true,
      image: Object.assign({}, dbResult.rows[0], { secure_url: secureUrl }),
      message: 'Image uploaded successfully'
    });
  } catch (error) {
    console.error('Error uploading image:', error);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/job-images/presigned-url
router.get('/presigned-url', async (req, res) => {
  try {
    const { objectName } = req.query;
    if (!objectName) {
      return res.status(400).json({ success: false, error: 'objectName is required' });
    }
    const url = await getPresignedUrl(objectName);
    res.json({ success: true, url: url });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
