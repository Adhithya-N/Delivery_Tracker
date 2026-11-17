import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

/**
 * Retrieve and validate the JWT signing secret from configuration.
 * Fails clearly if secret is missing to prevent insecure fallbacks.
 *
 * @returns {string} The active JWT secret
 */
function getJwtSecret() {
  const secret = config.jwtSecret?.trim();
  if (!secret) {
    throw new Error(
      '[Configuration Error] JWT_SECRET is not configured. Set a secure JWT_SECRET environment variable in .env.'
    );
  }
  return secret;
}

/**
 * Sign a JSON Web Token with claims and configurable expiration.
 *
 * @param {Object} claims - Claims to encode (must include userId and role)
 * @param {string} claims.userId - Subject / user ID
 * @param {string} claims.role - UserRole enum ('ADMIN' | 'OPERATIONS')
 * @param {string} [claims.email] - Optional user email for convenience
 * @param {Object} [options] - Additional JWT signing options
 * @param {string|number} [options.expiresIn] - Expiry duration (defaults to config.jwtExpiresIn / '15m')
 * @returns {string} Signed JWT token string
 */
export function signToken(claims, options = {}) {
  if (!claims || typeof claims !== 'object') {
    throw new Error('JWT claims must be provided as an object.');
  }

  if (!claims.userId || !claims.role) {
    throw new Error('JWT claims must include both userId and role.');
  }

  const secret = getJwtSecret();
  const expiresIn = options.expiresIn || config.jwtExpiresIn || '15m';

  const payload = {
    sub: claims.userId,
    userId: claims.userId,
    role: claims.role,
    ...(claims.email && { email: claims.email }),
  };

  return jwt.sign(payload, secret, {
    expiresIn,
    algorithm: 'HS256',
    ...options,
  });
}

/**
 * Verify and decode a JSON Web Token.
 *
 * @param {string} token - The raw JWT token string
 * @returns {Object} Decoded payload claims
 * @throws {jwt.JsonWebTokenError | jwt.TokenExpiredError | Error}
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('A valid token string is required for verification.');
  }

  const secret = getJwtSecret();

  return jwt.verify(token, secret, {
    algorithms: ['HS256'],
  });
}
