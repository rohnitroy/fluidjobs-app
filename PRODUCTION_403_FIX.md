# Production 403 Error Fix

## Problem
Frontend deployed on Vercel is getting 403 errors when calling authenticated endpoints:
- `/api/jobs-enhanced/list` → 403
- `/api/superadmin/pending-approvals` → 403
- `/api/admin-users` → 403

## Root Cause
The JWT token stored in the browser is either:
1. **Invalid** - JWT_SECRET on Render doesn't match the one used to sign the token
2. **Expired** - Token was signed with old secret before deployment
3. **Missing** - Token not being sent correctly from frontend

## Solution

### Step 1: Verify JWT_SECRET on Render
1. Go to Render Dashboard → Your Backend Service
2. Go to **Environment** tab
3. Verify `JWT_SECRET` matches your local `.env`:
   ```
   JWT_SECRET=a13d5c84b96f7c85cc8be251ec48d02a3df8a313b449c6b6445efaf82e78a16d1238578033e466f2feb1cb9d6b33d50f837dffe2d83199d4abc0caddfe88ca33
   ```
4. If it doesn't match or is missing, add/update it
5. **Redeploy** the backend service

### Step 2: Clear Browser Storage
After fixing JWT_SECRET on Render:
1. Open browser DevTools (F12)
2. Go to **Application** tab → **Storage**
3. Clear all storage:
   - Local Storage → Delete all `fluidjobs_token`, `admin_token`, `superadmin_token`, etc.
   - Session Storage → Delete all tokens
4. **Refresh** the page
5. **Login again** - this will generate a new token with the correct secret

### Step 3: Verify Environment Variables on Render
Ensure these are set in Render Environment:

```env
# Required
JWT_SECRET=a13d5c84b96f7c85cc8be251ec48d02a3df8a313b449c6b6445efaf82e78a16d1238578033e466f2feb1cb9d6b33d50f837dffe2d83199d4abc0caddfe88ca33
DATABASE_URL=postgresql://fluidadmin:admin123@72.60.103.151:5432/fluiddb
NODE_ENV=production
PORT=8000
FRONTEND_URL=https://fluidjobs.ai
BACKEND_URL=https://api.fluidjobs.ai

# Cloudinary (for file uploads)
CLOUDINARY_CLOUD_NAME=dgtbb6msw
CLOUDINARY_API_KEY=995257156513724
CLOUDINARY_API_SECRET=eyX4iPMJvKEAORlugJQYxEICUVk

# Email
RESEND_API_KEY=re_KEShTBo4_2csG9s2fyNE6oRbZ5s6u3Uuz
EMAIL_NOREPLY=noreply@fluidjobs.ai

# Google OAuth
GOOGLE_CLIENT_ID=696177358343-0aft2e237sej7pajtu8i9tqarj34vilm.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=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
GOOGLE_OAUTH_REDIRECT_URI=https://api.fluidjobs.ai/api/google-oauth/callback
ENCRYPTION_KEY=6e5fbd351e852561dd75ec6cfecb6c8064fc4e9964302d6e8a8e91607cc1f31f

# Sarvam AI (for resume analysis)
SARVAM_API_KEY=sk_1ht1ormx_SfNT1gi4PRWNePVKl6Kl6nWD
SARVAM_VISION_ENABLED=true

# Session
SESSION_SECRET=3f05b4d8547d162c18ceffc3b5c46f93ab6770b8b30bbfd2eec990b4b82b5e5d198d3728bb33f34d02e3f4cfffc0cffa32a3401978dd3f1
```

### Step 4: Test Authentication Flow
1. Go to https://fluidjobs.ai
2. Login with your credentials
3. Open DevTools → Network tab
4. Check the login response - should contain a `token` field
5. Verify subsequent API calls include `Authorization: Bearer <token>` header
6. Check response status - should be 200, not 403

### Step 5: Debug Token Issues
If still getting 403 after above steps:

**Check Backend Logs on Render:**
1. Go to Render Dashboard → Your Service → **Logs**
2. Look for JWT verification errors:
   ```
   jwt malformed
   invalid signature
   jwt expired
   ```

**Test Token Manually:**
```bash
# Get your token from browser localStorage
TOKEN="<your-token-here>"

# Test API call
curl -H "Authorization: Bearer $TOKEN" \
  https://api.fluidjobs.ai/api/jobs-enhanced/list

# Should return jobs list, not 403
```

## Quick Fix Script

Run this in browser console after logging in:

```javascript
// Check if token exists
const token = localStorage.getItem('fluidjobs_token') || 
              sessionStorage.getItem('fluidjobs_token');

console.log('Token exists:', !!token);
console.log('Token length:', token?.length);

// Test API call
fetch('https://api.fluidjobs.ai/api/jobs-enhanced/list', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
})
.then(r => r.json())
.then(data => console.log('API Response:', data))
.catch(err => console.error('API Error:', err));
```

## Common Issues

### Issue 1: JWT_SECRET Mismatch
**Symptom:** 403 error with "Invalid token" message
**Fix:** Update JWT_SECRET on Render, redeploy, clear browser storage, login again

### Issue 2: Token Expired
**Symptom:** 403 error after some time
**Fix:** Logout and login again to get fresh token

### Issue 3: CORS Issues
**Symptom:** Network error or CORS error in console
**Fix:** Verify `FRONTEND_URL` is set correctly on Render

### Issue 4: Database Connection
**Symptom:** 500 errors or "Database connection failed"
**Fix:** Verify `DATABASE_URL` is correct and database is accessible from Render

## Verification Checklist

- [ ] JWT_SECRET is set on Render and matches local
- [ ] Backend service redeployed after env var changes
- [ ] Browser storage cleared (localStorage + sessionStorage)
- [ ] Logged in again with fresh credentials
- [ ] Token is present in localStorage/sessionStorage
- [ ] API calls include Authorization header
- [ ] Backend logs show no JWT errors
- [ ] Jobs list loads successfully
- [ ] No 403 errors in browser console

## Next Steps After Fix

1. Test all authenticated endpoints:
   - Jobs list
   - Candidates list
   - User management
   - Approvals

2. Test file uploads:
   - Job cover images
   - Resume uploads
   - Profile images

3. Test Vision API integration:
   - Apply to job with resume
   - Check candidate profile for extracted skills
   - Verify resume score is calculated

## Support

If issues persist after following all steps:
1. Check Render logs for detailed error messages
2. Verify database connectivity
3. Test with a fresh user account
4. Check if permissions system is properly initialized in database
