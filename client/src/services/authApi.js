import api from './api';

/**
 * Authentication API module communicating with TrackFlow Express backend.
 * Endpoints:
 *  - POST /api/auth/login
 *  - POST /api/auth/register
 *  - GET  /api/auth/me
 *  - POST /api/auth/logout
 */

/**
 * Authenticate with email and password.
 * Backend returns { success: true, data: { token, user }, message }
 *
 * @param {Object} credentials
 * @param {string} credentials.email
 * @param {string} credentials.password
 * @returns {Promise<{ token: string, user: Object }>}
 */
export async function login({ email, password }) {
  const res = await api.post('/auth/login', { email, password });
  return res.data;
}

/**
 * Register a new user account.
 * Backend creates an OPERATIONS account and returns { success: true, data: user, message }
 * Note: Registration does not return a token; user must subsequently log in.
 *
 * @param {Object} payload
 * @param {string} payload.name
 * @param {string} payload.email
 * @param {string} payload.password
 * @returns {Promise<{ user: Object, message: string }>}
 */
export async function register({ name, email, password }) {
  const res = await api.post('/auth/register', { name, email, password });
  return {
    user: res.data,
    message: res.message || 'Registration completed successfully.',
  };
}

/**
 * Fetch profile of the currently authenticated user.
 * Passed skipAuthRedirect: true so initial session check failure does not trigger redirect loops.
 *
 * @returns {Promise<Object>} Safe user object
 */
export async function getMe() {
  const res = await api.get('/auth/me', null, { skipAuthRedirect: true });
  return res.data;
}

/**
 * Acknowledge session logout to the backend.
 *
 * @returns {Promise<Object>}
 */
export async function logout() {
  return await api.post('/auth/logout');
}

export default {
  login,
  register,
  getMe,
  logout,
};
