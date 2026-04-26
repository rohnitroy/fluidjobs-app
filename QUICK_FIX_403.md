# Quick Fix for 403 Errors - User Action Required

## The Problem
Users are getting 403 errors because their browser has **old/invalid JWT tokens** from before the latest deployment.

## Immediate Fix (Tell Users to Do This)

### Option 1: Clear Storage and Re-login (Recommended)
1. Go to https://fluidjobs.ai
2. **Logout** (if you can see the logout button)
3. Press `Ctrl + Shift + Delete` (Windows) or `Cmd + Shift + Delete` (Mac)
4. Select "Cookies and other site data"
5. Click "Clear data"
6. **Login again**
7. Jobs should now load!

### Option 2: Quick Console Fix (For Tech Users)
1. Go to https://fluidjobs.ai
2. Press `F12` to open DevTools
3. Go to **Console** tab
4. Paste this code and press Enter:
```javascript
// Clear all tokens
localStorage.clear();
sessionStorage.clear();
console.log('✅ Storage cleared! Please refresh and login again.');
```
5. Close DevTools
6. Refresh the page (F5)
7. Login again

### Option 3: Incognito/Private Window (Quick Test)
1. Open an **Incognito/Private** window
2. Go to https://fluidjobs.ai
3. Login
4. Jobs should load correctly
5. If it works, go back to normal window and clear storage (Option 1)

## Why This Happened
- Backend was redeployed with updated code
- Old tokens in browser are no longer valid
- Browser needs fresh tokens from new login

## Verify It's Fixed
After logging in, you should see:
- ✅ Jobs list loads on dashboard
- ✅ No 403 errors in browser console (F12)
- ✅ User list loads (for admins)
- ✅ Approvals load (for super admins)

## For Developers: Automatic Token Refresh

Add this to your frontend to automatically handle expired tokens:

```typescript
// In your API interceptor (axios or fetch wrapper)
axios.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 403) {
      // Clear tokens and redirect to login
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = '/login?expired=true';
    }
    return Promise.reject(error);
  }
);
```

## Still Not Working?

If clearing storage doesn't fix it:

1. **Check Render Logs:**
   - Go to Render Dashboard → Backend Service → Logs
   - Look for JWT errors

2. **Test API Directly:**
   ```bash
   # Login first to get a token
   curl -X POST https://api.fluidjobs.ai/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"your@email.com","password":"yourpassword"}'
   
   # Copy the token from response, then test:
   curl -H "Authorization: Bearer YOUR_TOKEN_HERE" \
     https://api.fluidjobs.ai/api/jobs-enhanced/list
   ```

3. **Check Database:**
   - Verify user exists in `users` table
   - Verify user has correct role
   - Verify permissions are initialized

## Prevention

To prevent this in future deployments:
1. Use longer JWT expiration times (currently might be too short)
2. Implement automatic token refresh
3. Show user-friendly "Session expired" message instead of 403
4. Add token validation before making API calls
