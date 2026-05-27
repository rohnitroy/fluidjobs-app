# Application Form Fixes - Deployment Checklist

## Pre-Deployment

- [ ] Read `APPLY_FORM_FIXES_SUMMARY.md` for overview
- [ ] Review `APPLY_FORM_BEFORE_AFTER.md` for detailed changes
- [ ] Backup database
- [ ] Backup code (git commit)
- [ ] Notify team about deployment

## Database Migration

- [ ] Connect to database: `psql -U postgres -d fluidjobs_db`
- [ ] Run migration:
  ```bash
  psql -U postgres -d fluidjobs_db -f ../database/migrations/046_add_job_profile_field.sql
  ```
- [ ] Verify migration:
  ```sql
  \d candidates
  -- Look for: job_profile | character varying(255)
  ```
- [ ] Check index:
  ```sql
  SELECT * FROM pg_indexes WHERE tablename = 'candidates' AND indexname LIKE '%job_profile%';
  ```

## Backend Deployment

- [ ] Pull latest code
- [ ] Verify changes in `/backend/routes/jobApplications.js`:
  - [ ] Email validation added
  - [ ] Phone validation added
  - [ ] CTC validation added
  - [ ] jobProfile field in INSERT query
  - [ ] jobProfile field in UPDATE query
  - [ ] 3-level fallback logic present
- [ ] Install dependencies: `npm install`
- [ ] Restart backend: `npm restart`
- [ ] Check logs for errors: `npm run dev`
- [ ] Verify backend is running: `curl http://localhost:8000/api/health`

## Frontend Deployment

- [ ] Pull latest code
- [ ] Verify changes in `/FluidJobs.ai/src/components/public-careers/ApplicationForm.tsx`:
  - [ ] validateCTC() function added
  - [ ] validateEmail() enhanced
  - [ ] validatePhone() enhanced
  - [ ] handleFileChange() with validation
  - [ ] CTC validation on submit
  - [ ] Rejection check on submit
- [ ] Build frontend: `npm run build`
- [ ] No TypeScript errors: `npm run tsc`
- [ ] Deploy to production

## Post-Deployment

- [ ] Clear browser cache (Ctrl+Shift+R or Cmd+Shift+R)
- [ ] Test application form:
  - [ ] Go to careers page
  - [ ] Click "Apply for Job"
  - [ ] Fill form with valid data
  - [ ] Submit form
  - [ ] See success message
- [ ] Verify database:
  ```sql
  SELECT candidate_id, full_name, email, job_profile, current_ctc, expected_ctc 
  FROM candidates 
  WHERE email = 'test@example.com' 
  ORDER BY created_at DESC 
  LIMIT 1;
  ```
- [ ] Check dashboard:
  - [ ] Go to admin dashboard
  - [ ] View candidates
  - [ ] Verify all fields display correctly

## Validation Testing

### Valid Data Test
- [ ] Name: "John Doe"
- [ ] Email: "john@example.com"
- [ ] Phone: "9876543210"
- [ ] Gender: "Male"
- [ ] Marital Status: "Single"
- [ ] Experience: "5"
- [ ] Currently Working: "Yes"
- [ ] Current Company: "Tech Corp"
- [ ] Notice Period: "1 Month"
- [ ] Current CTC: "5,00,000"
- [ ] Expected CTC: "8,00,000"
- [ ] City: "Bangalore"
- [ ] Work Mode: "Hybrid"
- [ ] CV: Upload PDF
- [ ] Result: ✅ Should succeed

### Invalid Email Test
- [ ] Email: "invalid-email"
- [ ] Result: ✅ Should show error "Please enter a valid email address"

### Invalid Phone Test
- [ ] Phone: "123456789" (9 digits)
- [ ] Result: ✅ Should show error "Phone number must be exactly 10 digits"

### Fake Phone Test
- [ ] Phone: "1111111111"
- [ ] Result: ✅ Should show error "Please enter a valid phone number"

### Invalid CTC Test
- [ ] Current CTC: "abc123"
- [ ] Result: ✅ Should show error "CTC must be a valid number"

### File Size Test
- [ ] Upload file > 10MB
- [ ] Result: ✅ Should show error with actual file size

### File Type Test
- [ ] Upload .txt file
- [ ] Result: ✅ Should show error "Only PDF, DOC, and DOCX files are allowed"

### Duplicate Application Test
- [ ] Apply with same email twice
- [ ] Result: ✅ Should show error "You have already applied for this job"

### Rejection Cooldown Test
- [ ] Apply as rejected candidate within cooldown
- [ ] Result: ✅ Should show error with remaining days

## Rollback Plan

If issues occur:

### Step 1: Identify Issue
- [ ] Check backend logs: `npm run dev`
- [ ] Check browser console: `F12 → Console`
- [ ] Check database: `psql -U postgres -d fluidjobs_db -c "SELECT 1"`

### Step 2: Rollback Database (if needed)
```sql
ALTER TABLE candidates DROP COLUMN IF EXISTS job_profile;
DROP INDEX IF EXISTS idx_candidates_job_profile;
```

### Step 3: Rollback Code
```bash
git revert <commit-hash>
npm restart
```

### Step 4: Verify Rollback
- [ ] Test application form
- [ ] Check database
- [ ] Verify no errors in logs

## Monitoring

After deployment, monitor:

- [ ] Backend error logs
- [ ] Frontend console errors
- [ ] Database query performance
- [ ] Application submission success rate
- [ ] User feedback

### Key Metrics to Track
- Application submission success rate (should be > 95%)
- Average form submission time (should be < 5 seconds)
- Error rate (should be < 1%)
- Database query time (should be < 100ms)

## Sign-Off

- [ ] QA: Tested and approved
- [ ] Backend: Verified and running
- [ ] Frontend: Verified and deployed
- [ ] Database: Migration successful
- [ ] Monitoring: Alerts configured
- [ ] Documentation: Updated

**Deployed By**: ___________________
**Date**: ___________________
**Time**: ___________________
**Status**: ✅ COMPLETE / ❌ FAILED

## Post-Deployment Notes

```
[Add any notes or issues encountered during deployment]
```

---

## Quick Reference

### Deployment Commands
```bash
# Database migration
psql -U postgres -d fluidjobs_db -f ../database/migrations/046_add_job_profile_field.sql

# Backend restart
npm restart

# Frontend build
npm run build

# Verify backend
curl http://localhost:8000/api/health

# Check database
psql -U postgres -d fluidjobs_db -c "SELECT COUNT(*) FROM candidates;"
```

### Verification Queries
```sql
-- Check migration
\d candidates

-- Check data
SELECT candidate_id, full_name, email, job_profile, current_ctc, expected_ctc 
FROM candidates 
ORDER BY created_at DESC 
LIMIT 5;

-- Check index
SELECT * FROM pg_indexes WHERE tablename = 'candidates';
```

### Troubleshooting
- See `APPLY_FORM_MIGRATION_GUIDE.md` for detailed troubleshooting
- See `APPLICATION_FORM_FIXES.md` for technical details
- See `APPLY_FORM_BEFORE_AFTER.md` for code changes

---

**Status**: ✅ Ready for Deployment
