import * as authService from '../services/auth.service.js';
import { getClientIp, recordLoginFailure, resetLoginFailures } from '../services/rateLimiter.service.js';
import { UnauthorizedError } from '../utils/errors.js';

/**
 * Controller handling user registration.
 */
export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    const user = await authService.registerUser({
      name,
      email,
      password,
    });

    res.status(201).json({
      success: true,
      data: user,
      message: 'User registered successfully.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Controller handling user login and token issuance.
 */
export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    const result = await authService.loginUser({
      email,
      password,
    });

    // Reset failed attempt history on successful authentication
    const ip = getClientIp(req);
    await resetLoginFailures({ email, ip });

    res.status(200).json({
      success: true,
      data: result,
      message: 'Authentication successful.',
    });
  } catch (error) {
    // Increment failed attempt counter only on invalid credentials (401)
    if (error instanceof UnauthorizedError || error.statusCode === 401) {
      try {
        const ip = getClientIp(req);
        const { email } = req.body || {};
        await recordLoginFailure({ email, ip });
      } catch (rateErr) {
        // Safe logging without credentials
        console.warn('[RateLimit Warning] Failed to record login failure:', rateErr.message);
      }
    }
    next(error);
  }
}

/**
 * Controller retrieving profile of the currently authenticated user.
 */
export async function getMe(req, res, next) {
  try {
    const user = await authService.getCurrentUser(req.user.id);

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Controller handling stateless user logout acknowledgement.
 */
export async function logout(_req, res, _next) {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
}
