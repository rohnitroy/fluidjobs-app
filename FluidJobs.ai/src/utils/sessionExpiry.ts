// Sends the user to the login page once their login token has expired.

const PUBLIC_PATHS = ['/login', '/auth/callback', '/candidate-registration', '/accept-invite', '/access-restricted'];

const isExpired = (token: string): boolean => {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof exp === 'number' && exp * 1000 <= Date.now();
  } catch {
    return false; // not a readable token: leave the decision to the server
  }
};

let redirected = false;

const check = () => {
  const path = window.location.pathname;
  if (path === '/' || PUBLIC_PATHS.some(p => path.startsWith(p))) return;

  const superAdminToken = localStorage.getItem('superadmin_token');
  const token = path.startsWith('/superadmin')
    ? superAdminToken
    : sessionStorage.getItem('fluidjobs_token') || superAdminToken;

  if (!token || !isExpired(token)) {
    redirected = false;
    return;
  }
  // Redirect once: a page with unsaved changes lets the user stay, and shouldn't ask again every 30 seconds
  if (redirected) return;
  redirected = true;

  // Clear this tab's login only. Other tabs share localStorage and run their own check.
  sessionStorage.removeItem('fluidjobs_token');
  sessionStorage.removeItem('fluidjobs_user');
  window.location.replace('/login?expired=1');
};

export const watchSessionExpiry = () => {
  check();
  setInterval(check, 30000);
  window.addEventListener('focus', check);
};
