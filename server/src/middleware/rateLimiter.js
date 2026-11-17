import {
  getClientIp,
  consumeRateLimit,
  checkLoginRateLimit,
} from '../services/rateLimiter.service.js';
import { config } from '../config/env.js';

/**
 * General API Rate Limiter middleware.
 * Enforces a sliding-window rate limit (default 120 req/min per IP) on /api/* routes.
 * Excludes health checks and CORS preflight OPTIONS requests.
 */
export async function apiRateLimiter(req, res, next) {
  // Always permit CORS preflight requests
  if (req.method === 'OPTIONS') {
    return next();
  }

  // Bypass container monitoring and health check endpoints
  const path = req.path || '';
  if (path === '/health' || path.startsWith('/health/') || path === '/health') {
    return next();
  }

  const ip = getClientIp(req);
  const key = `trackflow:ratelimit:api:${ip}`;
  const windowMs = config.rateLimitApiWindowMs;
  const limit = config.rateLimitApiMax;

  try {
    const result = await consumeRateLimit({ key, windowMs, limit });

    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', result.remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil((Date.now() + result.retryAfter * 1000) / 1000));

    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfter);
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please try again later.',
      });
    }

    return next();
  } catch (err) {
    // Fail-open principle: never drop requests due to rate limiting engine faults
    console.warn(`[RateLimit Error] Failed checking API rate limit for IP ${ip}: ${err.message}`);
    return next();
  }
}

/**
 * Authentication Burst Rate Limiter middleware.
 * Enforces a burst protection limit (default 20 req/min per IP) on auth endpoints.
 */
export async function authRateLimiter(req, res, next) {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const ip = getClientIp(req);
  const key = `trackflow:ratelimit:auth:burst:ip:${ip}`;
  const windowMs = config.rateLimitAuthWindowMs;
  const limit = config.rateLimitAuthMax;

  try {
    const result = await consumeRateLimit({ key, windowMs, limit });

    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', result.remaining);

    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfter);
      return res.status(429).json({
        success: false,
        message: 'Too many authentication attempts. Please try again later.',
      });
    }

    return next();
  } catch (err) {
    console.warn(`[RateLimit Error] Failed checking auth burst limit for IP ${ip}: ${err.message}`);
    return next();
  }
}

/**
 * Failed Login Protection Check middleware.
 * Inspects whether the requesting IP or account has exceeded failed attempt thresholds.
 * Returns HTTP 429 before validating credentials or hashing passwords.
 */
export async function checkFailedLoginLimit(req, res, next) {
  if (req.method === 'OPTIONS') {
    return next();
  }

  const ip = getClientIp(req);
  const { email } = req.body || {};

  try {
    const { blocked, retryAfter } = await checkLoginRateLimit({ email, ip });

    if (blocked) {
      res.setHeader('Retry-After', retryAfter || 60);
      return res.status(429).json({
        success: false,
        message: 'Too many failed login attempts. Please try again later.',
      });
    }

    return next();
  } catch (err) {
    console.warn(`[RateLimit Error] Failed checking login failure limit for IP ${ip}: ${err.message}`);
    return next();
  }
}
