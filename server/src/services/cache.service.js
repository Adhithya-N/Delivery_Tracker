import { getRedisClient } from '../config/redis.js';

export const CACHE_KEYS = {
  DASHBOARD_SUMMARY: 'trackflow:cache:dashboard:summary',
};

const DEFAULT_TTL_SECONDS = 60;

/**
 * Retrieve a cached JSON value from Redis.
 * Fails open (returns null on error or disconnect) without throwing.
 *
 * @param {string} key - Cache key
 * @returns {Promise<any|null>} Parsed value or null if not found/unreachable
 */
export async function getCache(key) {
  try {
    const client = getRedisClient();
    const data = await client.get(key);
    if (!data) return null;
    return JSON.parse(data);
  } catch (err) {
    console.warn(`[Cache Warning] Failed to read key '${key}': ${err.message}`);
    return null;
  }
}

/**
 * Store a JSON value in Redis with a TTL.
 * Fails open (logs warning) on error or disconnect without throwing.
 *
 * @param {string} key - Cache key
 * @param {any} value - Value to serialize and store
 * @param {number} [ttlSeconds=60] - Time to live in seconds
 * @returns {Promise<boolean>} True if stored successfully
 */
export async function setCache(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
  try {
    const client = getRedisClient();
    const serialized = JSON.stringify(value);
    await client.set(key, serialized, 'EX', ttlSeconds);
    return true;
  } catch (err) {
    console.warn(`[Cache Warning] Failed to set key '${key}': ${err.message}`);
    return false;
  }
}

/**
 * Delete a cache key from Redis.
 * Fails safely (logs warning) on error or disconnect without throwing.
 *
 * @param {string} key - Cache key to remove
 * @returns {Promise<boolean>} True if deleted
 */
export async function deleteCache(key) {
  try {
    const client = getRedisClient();
    await client.del(key);
    return true;
  } catch (err) {
    console.warn(`[Cache Warning] Failed to delete key '${key}': ${err.message}`);
    return false;
  }
}

/**
 * Explicit post-commit invalidation hook for the dashboard summary.
 * Triggered after successful mutations across shipments, dispatch, drivers, and vehicles.
 */
export async function invalidateDashboardSummary() {
  const deleted = await deleteCache(CACHE_KEYS.DASHBOARD_SUMMARY);
  if (deleted) {
    console.log('[Cache Invalidation] Purged dashboard summary cache key.');
  }
  return deleted;
}
