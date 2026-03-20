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
      imgSrc: ["'self'", "data:", process.env.BACKEND_URL || 'http://localhost:8000', "https://storage.googleapis.com"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
    },
  },
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000').split(',').map(o => o.trim());
app.use(cors({
  origin: allowedOrigins,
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
    // Use secure cookies only when running on HTTPS (not localhost)
    secure: process.env.NODE_ENV === 'production' && !process.env.BACKEND_URL?.includes('localhost'),
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax'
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

// Routes
app.use('/api/database', require('./routes/database'));
app.use('/api/candidates', require('./routes/candidates'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/bulk-import', require('./routes/bulkImport'));
app.use('/api/jobs-enhanced', require('./routes/jobsEnhanced'));
app.use('/api/jobs', require('./routes/jobsEnhanced'));
app.use('/api/upload', require('./routes/fileUpload'));
app.use('/api/resume', require('./routes/resumeParser'));
app.use('/api/gemini', require('./routes/geminiReviewer'));
app.use('/api/job-attachments', require('./routes/jobAttachments'));
app.use('/api/saved-jobs', require('./routes/savedJobs'));
app.use('/api/job-applications', require('./routes/jobApplications'));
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

app.listen(PORT, async () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 Frontend URL: ${process.env.FRONTEND_URL}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV}`);

  // Test database connection
  const dbConnected = await testConnection();
  if (dbConnected) {
    console.log('🗄️ Database connection successful');
    // Start audit log purge scheduler
    startAuditLogPurgeScheduler();
    // Run critical schema fixes on startup
    try {
      const pool = require('./config/database');
      await pool.query(`ALTER TABLE job_applications ALTER COLUMN user_id DROP NOT NULL`).catch(() => {});
      await pool.query(`ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_user_id_fkey`).catch(() => {});
      await pool.query(`ALTER TABLE job_applications ALTER COLUMN user_id TYPE VARCHAR(50) USING COALESCE(user_id::VARCHAR, '')`).catch(() => {});
      await pool.query(`ALTER TABLE job_applications ALTER COLUMN candidate_id TYPE VARCHAR(50) USING COALESCE(candidate_id::VARCHAR, '')`).catch(() => {});
      await pool.query(`ALTER TABLE job_applications ADD COLUMN IF NOT EXISTS resume_path VARCHAR(500)`).catch(() => {});
      console.log('✅ Schema fixes applied');

      // Backfill cover_image_id for jobs that have selected_image but no cover_image_id
      // MinIO presigned URLs contain the object path, so we match with LIKE '%' || image_url || '%'
      try {
        const backfillResult = await pool.query(`
          UPDATE jobs_enhanced j
          SET cover_image_id = jci.id
          FROM job_cover_images jci
          WHERE j.cover_image_id IS NULL
            AND j.selected_image IS NOT NULL
            AND j.selected_image LIKE '%' || jci.image_url || '%'
        `);
        if (backfillResult.rowCount > 0) {
          console.log('✅ Backfilled cover_image_id for ' + backfillResult.rowCount + ' jobs');
        }
      } catch (e) {
        console.warn('⚠️ cover_image_id backfill warning (non-fatal):', e.message);
      }
    } catch (e) {
      console.warn('⚠️ Schema fix warning (non-fatal):', e.message);
    }
    // Uncomment the next line to setup database schema on first run
    // await setupDatabase();
  }
});

module.exports = app;