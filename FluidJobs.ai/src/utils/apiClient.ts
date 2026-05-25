/**
 * Global API Client with Error Handling
 * Logs out users on 403 errors (access denied)
 * Shows toast for other errors
 */

import { useToast } from '../contexts/ToastContext';

let toastInstance: ReturnType<typeof useToast> | null = null;

// Store toast instance globally (set by App.tsx)
export const setToastInstance = (toast: ReturnType<typeof useToast>) => {
  toastInstance = toast;
};

interface FetchOptions extends RequestInit {
  skipErrorToast?: boolean;
}

/**
 * Logout user and redirect to login
 */
const handleLogout = () => {
  // Clear all auth tokens and user data
  localStorage.removeItem('token');
  localStorage.removeItem('superadmin_token');
  localStorage.removeItem('superadmin');
  sessionStorage.removeItem('fluidjobs_token');
  sessionStorage.removeItem('fluidjobs_user');
  sessionStorage.clear();
  
  // Redirect to login
  window.location.href = '/login';
};

/**
 * Enhanced fetch wrapper with global error handling
 * Logs out on 403 (access denied), shows toast for other errors
 */
export const apiFetch = async (url: string, options: FetchOptions = {}) => {
  const { skipErrorToast = false, ...fetchOptions } = options;

  try {
    const response = await fetch(url, fetchOptions);

    // Handle error status codes
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));

      // Get error message from response or use default
      const errorMessage = errorData.error || errorData.message || 'An error occurred';

      // 403 Forbidden - User doesn't have permission to access this feature
      // Log them out immediately
      if (response.status === 403) {
        handleLogout();
        return {
          ok: false,
          status: response.status,
          data: errorData,
          json: async () => errorData,
        };
      }

      // Show toast for other errors (unless skipErrorToast is true)
      if (!skipErrorToast && toastInstance) {
        if (response.status === 401) {
          toastInstance.showToast(
            'error',
            'Session Expired',
            'Your session has expired. Please refresh the page or log in again.',
            7000
          );
        } else if (response.status >= 500) {
          toastInstance.showToast(
            'error',
            'Server Error',
            'The server encountered an error. Please try again later.',
            5000
          );
        } else {
          toastInstance.showToast(
            'error',
            'Error',
            errorMessage,
            5000
          );
        }
      }

      // Return error response for component-level handling if needed
      return {
        ok: false,
        status: response.status,
        data: errorData,
        json: async () => errorData,
      };
    }

    // Success response
    const data = await response.json().catch(() => ({}));
    return {
      ok: true,
      status: response.status,
      data,
      json: async () => data,
    };
  } catch (error) {
    if (!skipErrorToast && toastInstance) {
      toastInstance.showToast(
        'error',
        'Network Error',
        'Failed to connect to the server. Please check your internet connection.',
        5000
      );
    }
    throw error;
  }
};

/**
 * Axios-like wrapper for easier migration
 * Usage: const { data, ok } = await apiClient.get('/api/endpoint')
 */
export const apiClient = {
  get: (url: string, options?: FetchOptions) =>
    apiFetch(url, { ...options, method: 'GET' }),

  post: (url: string, body?: any, options?: FetchOptions) =>
    apiFetch(url, {
      ...options,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: (url: string, body?: any, options?: FetchOptions) =>
    apiFetch(url, {
      ...options,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: (url: string, options?: FetchOptions) =>
    apiFetch(url, { ...options, method: 'DELETE' }),

  patch: (url: string, body?: any, options?: FetchOptions) =>
    apiFetch(url, {
      ...options,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
};
