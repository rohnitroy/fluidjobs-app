# Migration 041 Deployment Guide

## Overview
Migration 041 adds missing candidate fields to properly store application data:
- `current_ctc` - Current CTC for employed candidates
- `last_ctc` - Last CTC for unemployed candidates  
- `last_company` - Previous company name
- `currently_employed` - Boolean tracking employment status
- `linkedin_url` - LinkedIn profile URL (already exists, now being used)

## Deployment Steps

### 1. Run Migration on Production Database

SSH into your production server and run:

```bash
cd /path/to/FluidJobs.ai/backend
node run-migration-041.js
```

Or run the SQL directly:

```bash
psql -h 72.60.103.151 -U fluidadmin -d fluiddb -f ../database/migrations/041_add_missing_candidate_fields.sql
```

### 2. Verify Migration

Check that the columns were added:

```sql
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'candidates' 
AND column_name IN ('current_ctc', 'last_ctc', 'last_company', 'currently_employed');
```

Expected output:
```
   column_name     |     data_type      | is_nullable 
-------------------+--------------------+-------------
 current_ctc       | numeric            | YES
 last_ctc          | numeric            | YES
 last_company      | character varying  | YES
 currently_employed| boolean            | YES
```

### 3. Verify Auto-Deployment

The code changes have been pushed to `main` branch and should auto-deploy to:
- **Backend**: Render (https://api.fluidjobs.ai)
- **Frontend**: Vercel (https://fluidjobs.ai)

Check deployment status:
- Render: https://dashboard.render.com
- Vercel: https://vercel.com/dashboard

### 4. Test the Fixes

#### Test 1: New Application Submission
1. Go to https://fluidjobs.ai/careers
2. Click "Apply Now" on any job
3. Fill out the form including:
   - LinkedIn URL (new field in Step 1)
   - Currently Working: Yes → Fill Current Company, Notice Period, Current CTC
   - Currently Working: No → Fill Last Company, Earliest DOJ, Last CTC
   - Expected CTC
4. Submit application
5. Verify in admin dashboard that all fields are saved

#### Test 2: Edit Candidate Details
1. Go to admin dashboard → Candidates
2. Click on a candidate → Edit icon
3. Verify that Gender, Marital Status, and Earliest DOJ pre-populate correctly
4. Edit LinkedIn URL field
5. Save changes
6. Verify changes are persisted

#### Test 3: Mobile View
1. Open https://fluidjobs.ai/careers on mobile device
2. Verify job cards show:
   - Correct location
   - Correct work mode
   - CTC only if recruiter enabled it (not "CTC: Not Specified" when hidden)

## What Was Fixed

### Backend Changes
- ✅ Added migration 041 to create missing database columns
- ✅ Updated `backend/routes/jobApplications.js` to save all form fields
- ✅ Implemented conditional logic: only save current_company/notice_period if currently working
- ✅ Only save last_company/last_ctc if not currently working
- ✅ Added `currently_employed` boolean field
- ✅ Updated both INSERT and UPDATE queries for new and existing candidates

### Frontend Changes
- ✅ Added LinkedIn URL field to ApplicationForm (Step 1 - Personal Information)
- ✅ Fixed Gender and Marital Status dropdowns to handle case-insensitive values
- ✅ Added LinkedIn display and edit in CandidateProfile
- ✅ Fixed Earliest DOJ date field formatting and pre-population
- ✅ Fixed mobile JobCardMobile to respect CTC visibility settings
- ✅ Updated JobGridMobile to match desktop behavior

## Rollback Plan

If issues occur, rollback the migration:

```sql
-- Remove added columns
ALTER TABLE candidates DROP COLUMN IF EXISTS current_ctc;
ALTER TABLE candidates DROP COLUMN IF EXISTS last_ctc;
ALTER TABLE candidates DROP COLUMN IF EXISTS last_company;
ALTER TABLE candidates DROP COLUMN IF EXISTS currently_employed;

-- Remove migration record
DELETE FROM schema_migrations WHERE migration_name = '041_add_missing_candidate_fields.sql';
```

Then revert the code:
```bash
git revert 953a66d8  # Revert frontend fixes
git revert bf87808a  # Revert backend fixes
git push origin main
```

## Support

If you encounter any issues:
1. Check backend logs on Render dashboard
2. Check frontend logs in browser console
3. Verify database connection and migration status
4. Contact development team

## Commits

- `bf87808a` - Backend: Add missing candidate fields
- `953a66d8` - Frontend: Fix edit form and mobile display
