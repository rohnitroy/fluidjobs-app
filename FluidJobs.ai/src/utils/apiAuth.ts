// Sends the user's login with every request to our API, so a screen can't forget it.
import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'}/api/`;

/** The login for the current page. A SuperAdmin's is stored separately from other staff's. */
export const currentToken = (): string | null => {
  const superAdminToken = localStorage.getItem('superadmin_token');
  return window.location.pathname.startsWith('/superadmin')
    ? superAdminToken
    : sessionStorage.getItem('fluidjobs_token') || superAdminToken;
};

// Some screens send "Bearer null" when they look for the login in the wrong place
const isRealToken = (header: unknown) => /^Bearer [^.\s]+\.[^.\s]+\.[^.\s]+$/.test(String(header || ''));

export const sendLoginWithRequests = () => {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const isRequest = input instanceof Request;
    const url = isRequest ? (input as Request).url : String(input);
    const token = currentToken();
    if (!token || !url.startsWith(API)) return nativeFetch(input, init);

    const headers = new Headers(init?.headers || (isRequest ? (input as Request).headers : undefined));
    if (!isRealToken(headers.get('Authorization'))) headers.set('Authorization', `Bearer ${token}`);
    return nativeFetch(input, { ...init, headers });
  };

  axios.interceptors.request.use((config: any) => {
    const token = currentToken();
    if (token && String(config.url).startsWith(API) && !isRealToken(config.headers?.Authorization)) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });
};
