/**
 * Reusable HTTP API client for TrackFlow frontend.
 * Provides consistent error handling, parameter encoding, JSON parsing,
 * JWT credential attachment, and centralized 401 expiration handling.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const TOKEN_STORAGE_KEY = 'trackflow_auth_token';

/**
 * Custom error class for API request failures.
 */
export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Retrieve the current persisted token from browser storage.
 * Note: localStorage tokens are accessible to client JavaScript and are therefore
 * subject to exposure if an XSS vulnerability occurs. This is not equivalent to an HttpOnly cookie.
 */
export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota/permission errors
  }
}

export function removeStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage quota/permission errors
  }
}

// Concurrency guard to prevent duplicate 401 events and redirect thrashing
let isHandlingUnauthorized = false;

function handleUnauthorizedResponse(endpoint) {
  if (isHandlingUnauthorized) return;
  isHandlingUnauthorized = true;

  removeStoredToken();

  window.dispatchEvent(
    new CustomEvent('trackflow:unauthorized', {
      detail: { endpoint, timestamp: Date.now() },
    })
  );

  setTimeout(() => {
    isHandlingUnauthorized = false;
  }, 1000);
}

/**
 * Build URL query string from parameters object, omitting nullish or empty values.
 * @param {Record<string, any>} params
 * @returns {string}
 */
function buildQueryString(params) {
  if (!params || typeof params !== 'object') return '';
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  });

  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : '';
}

/**
 * Core HTTP request handler.
 * Automatically attaches Authorization header if token exists.
 *
 * @param {string} endpoint - API route path (e.g., '/dashboard/summary')
 * @param {RequestInit & { params?: Record<string, any>, skipAuthRedirect?: boolean }} options
 * @returns {Promise<any>}
 */
export async function apiRequest(
  endpoint,
  { method = 'GET', params, body, headers = {}, skipAuthRedirect = false, ...customConfig } = {}
) {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}${buildQueryString(params)}`;

  const token = getStoredToken();

  const requestHeaders = {
    Accept: 'application/json',
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(token && !headers.Authorization ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  const config = {
    method,
    headers: requestHeaders,
    ...customConfig,
  };

  if (body) {
    config.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, config);
  } catch (networkError) {
    // Network errors (e.g. backend down, CORS failure)
    throw new ApiError(
      'Unable to connect to the TrackFlow server. Please check your network connection and ensure the backend is running.',
      0,
      { originalError: networkError.message }
    );
  }

  // Parse JSON response safely
  let responseData = null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      responseData = await response.json();
    } catch {
      responseData = null;
    }
  }

  if (!response.ok) {
    // Handle 401 Unauthorized expiration
    if (response.status === 401 && !skipAuthRedirect) {
      handleUnauthorizedResponse(cleanEndpoint);
    }

    // Extract safe backend error message if available
    const errorMessage =
      responseData?.message ||
      (response.status === 401
        ? 'Your session has expired. Please log in again.'
        : response.status === 403
        ? 'Access forbidden. You do not have permission for this resource.'
        : response.status === 404
        ? 'The requested resource was not found.'
        : response.status === 409
        ? 'A conflict occurred while processing this request.'
        : response.status >= 500
        ? 'A server error occurred. Please try again later.'
        : `Request failed with status ${response.status}.`);

    throw new ApiError(errorMessage, response.status, responseData);
  }

  return responseData;
}

export const api = {
  get: (endpoint, params, options) => apiRequest(endpoint, { method: 'GET', params, ...options }),
  post: (endpoint, body, options) => apiRequest(endpoint, { method: 'POST', body, ...options }),
  patch: (endpoint, body, options) => apiRequest(endpoint, { method: 'PATCH', body, ...options }),
  delete: (endpoint, options) => apiRequest(endpoint, { method: 'DELETE', ...options }),
};

export default api;
