import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';

/**
 * Hash a plain-text password using bcryptjs.
 * Work factor defaults to config.bcryptSaltRounds (12).
 *
 * @param {string} password - The plain-text password to hash
 * @param {number} [saltRounds] - Optional override for work factor
 * @returns {Promise<string>} The resulting password hash
 */
export async function hashPassword(password, saltRounds = config.bcryptSaltRounds) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password must be a non-empty string.');
  }

  const rounds = Number.isInteger(saltRounds) && saltRounds >= 10 ? saltRounds : 12;
  const salt = await bcrypt.genSalt(rounds);
  return await bcrypt.hash(password, salt);
}

/**
 * Verify a plain-text password against a stored bcrypt hash.
 * Constant-time comparison executed inside bcryptjs.
 *
 * @param {string} password - The plain-text password to verify
 * @param {string} hash - The stored bcrypt hash
 * @returns {Promise<boolean>} True if match, false otherwise
 */
export async function verifyPassword(password, hash) {
  if (!password || typeof password !== 'string' || !hash || typeof hash !== 'string') {
    return false;
  }

  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
