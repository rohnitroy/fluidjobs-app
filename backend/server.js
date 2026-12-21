const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const session = require('express-session');
const passport = require('./config/passport');
const { testConnection, setupDatabase } = require('./utils/dbSetup');
const { startAuditLogPurgeScheduler } = require('./utils/auditScheduler');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: [
        "'self'", 
        "data:", 
        process.env.BACKEND_URL || 'http://localhost:8000', 
        "https://storage.googleapis.com",
        "https://s3.fluidjobs.ai:9002",
        "https://s3.fluidjobs.ai"
      ],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
    },
  },
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map(o => o.trim());
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, mobile apps, etc.)
    if (!origin) return callback(null, true);
    
    // Production domains
    if (
      origin === 'https://fluidjobs.ai' || origin === 'https://www.fluidjobs.ai' ||
      origin === 'https://fluid.live' || origin === 'https://www.fluid.live' ||
      origin === 'https://fluidlivewebsite.vercel.app'
    ) {
      return callback(null, true);
    }

    // Allow all Vercel preview deployments for fluidlivewebsite
    if (/^https:\/\/fluidlivewebsite[a-z0-9-]*\.vercel\.app$/.test(origin)) return callback(null, true);
    
    // Allow exact matches from FRONTEND_URL env
    if (allowedOrigins.includes(origin)) return callback(null, true);
    
    // Allow all Vercel preview deployments for this project
    if (/^https:\/\/fluid-jobs[a-z0-9-]*\.vercel\.app$/.test(origin)) return callback(null, true);
    
    // Allow localhost for dev
    if (/^http:\/\/localhost:\d+$/.test(origin)) return callback(null, true);
    
    console.log(`CORS: Blocked origin ${origin}`);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
  cookie: {
    // Cross-domain (Vercel + Render): requires secure + sameSite none
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
  }
}));

// Passport middleware
app.use(passport.initialize());
app.use(passport.session());

// Routes
app.get('/', (req, res) => {
  res.json({
    message: 'FluidJobs.ai Backend API',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      candidates: '/api/candidates',
      profile: '/api/profile'
    }
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'FluidJobs.ai Backend is running!',
    timestamp: new Date().toISOString()
  });
});

// Cloudinary health check — hit /api/health/minio to verify storage
app.get('/api/health/minio', async (req, res) => {
  try {
    const { healthCheck } = require('./services/cloudinaryService');
    const result = await healthCheck();
    res.json({ provider: 'cloudinary', ...result });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

// Everything below needs a login, except the public addresses listed in requireStaffLogin.js
app.use('/api', require('./middleware/requireStaffLogin').requireStaffLogin);

// Maintenance tools
const superAdminOnly = require('./middleware/auth').requireRole('superadmin');

// Routes
app.use('/api/database', superAdminOnly, require('./routes/database'));
app.use('/api/candidates', require('./routes/candidates'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/bulk-import', require('./routes/bulkImport'));
app.use('/api/jobs-enhanced', require('./routes/jobsEnhanced'));
app.use('/api/jobs', require('./routes/jobsEnhanced'));
app.use('/api/upload', require('./routes/fileUpload'));
app.use('/api/resume', require('./routes/resumeParser'));
app.use('/api/job-attachments', require('./routes/jobAttachments'));
app.use('/api/saved-jobs', require('./routes/savedJobs'));
app.use('/api/job-applications', require('./routes/jobApplications'));
app.use('/api', require('./routes/verificationCalls')); // AI verification calls: agent results + review
app.use('/api/forgot-password', require('./routes/forgotPassword'));
app.use('/api/superadmin', require('./routes/superadmin'));
app.use('/api/admin', require('./routes/admin-users'));
app.use('/api/candidate-restrictions', require('./routes/candidateRestrictions'));
app.use('/api/job-stages', require('./routes/jobCandidateStages'));
app.use('/api/candidate-job-status', require('./routes/candidateJobStatus'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/contact-support', require('./routes/contactSupport'));
app.use('/api/resume-form', require('./routes/resumeForm'));
app.use('/api/audit-logs', require('./routes/auditLogs'));
app.use('/api/image-proxy', require('./routes/imageProxy'));
app.use('/api/job-images', require('./routes/jobImages'));
app.use('/api/recruiters-analytics', require('./routes/recruiters-analytics'));
app.use('/api/recruiters', require('./routes/recruiter-assignments'));
app.use('/api/candidate-assignments', require('./routes/candidateAssignments'));
app.use('/api/pipeline-stages', require('./routes/pipelineStages'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/suggestions', require('./routes/suggestions'));
app.use('/api/google-oauth', require('./routes/googleOAuth'));
app.use('/api/interviews', require('./routes/interviews'));
app.use('/api/server-admin', require('./routes/serverAdmin'));
app.use('/api/realtime', require('./routes/realtime'));
app.use('/api/debug', superAdminOnly, require('./routes/debug')); // Debug endpoints for tracking resume analysis
app.use('/api/migrations', superAdminOnly, require('./routes/migrations')); // Migration endpoints


// Stub notification endpoint - silences 404 until notification system is implemented
app.post('/api/notifications/stage-update', (req, res) => {
  res.json({ success: true, message: 'Notification queued (stub)' });
});

// Serve uploaded files with proper headers
const uploadsPath = process.env.UPLOADS_PATH || path.join(__dirname, 'uploads');
app.use('/uploads', express.static(uploadsPath, {
  setHeaders: (res, filePath) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000');
  }
}));

// Add a test endpoint to check file serving — development only
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/test-file-serving', (req, res) => {
    res.json({
      message: 'File serving is working',
      uploadsPath: '/uploads',
      backendUrl: process.env.BACKEND_URL || 'http://localhost:8000'
    });
  });
}
// File upload route added

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const server = app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 Frontend URL: ${process.env.FRONTEND_URL}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV}`);
});

// Run DB init after port is bound so Render's port scanner succeeds
async function initDb() {
  const dbConnected = await testConnection();
  if (!dbConnected) return;

  console.log('🗄️ Database connection successful');
  startAuditLogPurgeScheduler();

  try {
    const pool = require('./config/database');
    await pool.query(`ALTER TABLE job_applications ALTER COLUMN user_id DROP NOT NULL`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_user_id_fkey`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications ALTER COLUMN user_id TYPE VARCHAR(50) USING COALESCE(user_id::VARCHAR, '')`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications ALTER COLUMN candidate_id TYPE VARCHAR(50) USING COALESCE(candidate_id::VARCHAR, '')`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS resume_path VARCHAR(500)`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS resume_score INTEGER`).catch(() => {});
    await pool.query(`ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS extracted_skills JSONB`).catch(() => {});
    await pool.query(`
      CREATE TABLE IF NOT EXISTS candidate_edit_history (
        id            SERIAL PRIMARY KEY,
        candidate_id  VARCHAR(50)  NOT NULL,
        job_id        INTEGER,
        field_name    VARCHAR(100) NOT NULL,
        field_label   VARCHAR(100) NOT NULL,
        old_value     TEXT,
        new_value     TEXT,
        edited_by_id  VARCHAR(50),
        edited_by     VARCHAR(200) NOT NULL DEFAULT 'System',
        edited_by_role VARCHAR(100),
        edited_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      )
    `).catch(() => {});
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_ceh_candidate_id ON candidate_edit_history(candidate_id)`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'Database'`).catch(() => {});
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT`).catch(() => {});
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS ip_location VARCHAR(255)`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45)`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS referred_by VARCHAR(100)`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS job_profile VARCHAR(100)`).catch(() => {});
    await pool.query(`ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS resume_link TEXT`).catch(() => {});
    // Log AI configuration status
    console.log(`🤖 Sarvam AI: key=${process.env.SARVAM_API_KEY ? 'SET' : 'MISSING'}, vision=${process.env.SARVAM_VISION_ENABLED || 'false'}`);
    console.log(`☁️ Cloudinary: cloud=${process.env.CLOUDINARY_CLOUD_NAME || 'dgtbb6msw'}, key=${process.env.CLOUDINARY_API_KEY ? 'SET' : 'MISSING'}`);
    // Backfill source for candidates with no job applications (they were bulk-imported or manually added)
    await pool.query(`
      UPDATE public.candidates
      SET source = 'Bulk Import'
      WHERE (source IS NULL OR source = 'Database')
        AND candidate_id NOT IN (SELECT DISTINCT candidate_id FROM job_applications WHERE candidate_id IS NOT NULL)
    `).catch(() => {});
    console.log('✅ Schema fixes applied');

    try {
      const jobsToFix = await pool.query(
        `SELECT id, selected_image FROM jobs_enhanced WHERE cover_image_id IS NULL AND selected_image IS NOT NULL`
      );
      const allImages = await pool.query(`SELECT id, image_url FROM job_cover_images`);
      let backfillCount = 0;
      for (const job of jobsToFix.rows) {
        let decoded;
        try { decoded = decodeURIComponent(job.selected_image); } catch(e) { decoded = job.selected_image; }
        const match = allImages.rows.find(img => decoded.indexOf(img.image_url) !== -1);
        if (match) {
          await pool.query(`UPDATE jobs_enhanced SET cover_image_id = $1 WHERE id = $2`, [match.id, job.id]);
          backfillCount++;
        }
      }
      if (backfillCount > 0) console.log('✅ Backfilled cover_image_id for ' + backfillCount + ' jobs');
    } catch (e) {
      console.warn('⚠️ cover_image_id backfill warning (non-fatal):', e.message);
    }
  } catch (e) {
    console.warn('⚠️ Schema fix warning (non-fatal):', e.message);
  }
}

initDb();

module.exports = app;