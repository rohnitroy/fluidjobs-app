# Application Form Migration Guide

## Quick Start

### 1. Run Database Migration
```bash
cd backend
psql -U postgres -d fluidjobs_db -f ../database/migrations/046_add_job_profile_field.sql
```

Or if using a different database user/name:
```bash
psql -U your_db_user -d your_db_name -f ../database/migrations/046_add_job_profile_field.sql
```

### 2. Restart Backend Server
```bash
npm restart
# or
npm run dev
```

### 3. Clear Frontend Cache (Optional but Recommended)
- Hard refresh browser: `Ctrl+Shift+R` (Windows/Linux) or `Cmd+Shift+R` (Mac)
- Or clear browser cache for the application

## What Changed

### Database
- Added `job_profile` column to `candidates` table
- Added index on `job_profile` for faster queries

### Backend (`/backend/routes/jobApplications.js`)
- Enhanced validation for email, phone, CTC fields
- Now saves `jobProfile` field for all applications
- Multi-level fallback for database compatibility
- Better error messages

### Frontend (`/FluidJobs.ai/src/components/public-careers/ApplicationForm.tsx`)
- Added CTC validation
- Enhanced email/phone validation
- File size and type validation
- Rejection check on form submission
- Better error messages

## Verification

### Check Database Migration
```sql
-- Connect to your database and run:
\d candidates
-- Look for: job_profile | character varying(255)
```

### Test Application Form
1. Go to careers page
2. Click "Apply for Job"
3. Fill form with test data:
   - Name: Test User
   - Email: test@example.com
   - Phone: 9876543210
   - Job Profile: Senior Developer (for general applications)
   - Current CTC: 5,00,000
   - Expected CTC: 8,00,000
4. Upload a PDF resume
5. Submit form
6. Check database:
```sql
SELECT candidate_id, full_name, email, job_profile, current_ctc, expected_ctc 
FROM candidates 
WHERE email = 'test@example.com' 
ORDER BY created_at DESC 
LIMIT 1;
```

### Expected Output
```
 candidate_id |  full_name  |      email       | job_profile | current_ctc | expected_ctc
--------------+-------------+------------------+-------------+-------------+--------------
 C-XXXXX      | Test User   | test@example.com | Senior Dev  |      500000 |       800000
```

## Troubleshooting

### Migration Fails
**Error**: `column "job_profile" already exists`
- This is fine! The migration uses `IF NOT EXISTS`, so it won't fail
- The column already exists in your database

**Error**: `permission denied for schema public`
- Make sure you're using a database user with ALTER TABLE permissions
- Or run migration as superuser: `psql -U postgres ...`

### Form Still Not Saving jobProfile
1. Check backend logs for errors
2. Verify migration ran successfully: `\d candidates` in psql
3. Restart backend server
4. Clear browser cache and hard refresh

### File Upload Fails
- Check file size (must be < 10MB)
- Check file type (must be PDF, DOC, or DOCX)
- Check Cloudinary credentials in `.env`

### Validation Errors
- Email must be valid format (name@domain.com)
- Phone must be exactly 10 digits
- CTC must be numeric and > 0
- All required fields must be filled

## Rollback (If Needed)

If you need to rollback the migration:
```sql
ALTER TABLE candidates DROP COLUMN IF EXISTS job_profile;
DROP INDEX IF EXISTS idx_candidates_job_profile;
```

## Support

If you encounter issues:
1. Check backend logs: `npm run dev` (look for errors)
2. Check browser console: F12 → Console tab
3. Verify database connection: `psql -U postgres -d fluidjobs_db -c "SELECT 1"`
4. Check .env file for correct database credentials
