import crypto from 'crypto';
import { getRedisClient } from '../config/redis.js';
import { config } from '../config/env.js';

/**
 * Atomic sliding-window rate limit check-and-record Lua script.
 * Uses Redis Sorted Sets (ZSET) where score = timestamp (ms).
 *
 * KEYS[1]: rate limit key
 * ARGV[1]: current timestamp in milliseconds (now)
 * ARGV[2]: sliding window in milliseconds (windowMs)
 * ARGV[3]: request limit (limit)
 * ARGV[4]: unique member identifier
 *
 * Returns: { allowed (1 or 0), remaining, retryAfterSeconds }
 */
const SLIDING_WINDOW_RECORD_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local clearBefore = now - window

-- Purge timestamps older than the sliding window
redis.call('ZREMRANGEBYSCORE', key, '-inf', clearBefore)

-- Count current attempts within window
local currentCount = redis.call('ZCARD', key)

if currentCount < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window + 1000)
  return { 1, limit - currentCount - 1, math.ceil(window / 1000) }
else
  -- Calculate retry-after based on oldest entry in current window
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfter = 1
  if oldest and #oldest >= 2 then
    local oldestScore = tonumber(oldest[2])
    local diff = (oldestScore + window) - now
    if diff > 0 then
      retryAfter = math.ceil(diff / 1000)
    end
  end
  return { 0, 0, retryAfter }
end
`;

/**
 * Check-only Lua script (does not increment/record unless invoked).
 * Used to check failed login penalties before attempting authentication.
 */
const SLIDING_WINDOW_CHECK_ONLY_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local clearBefore = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', clearBefore)
local currentCount = redis.call('ZCARD', key)

if currentCount >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retryAfter = 1
  if oldest and #oldest >= 2 then
    local oldestScore = tonumber(oldest[2])
    local diff = (oldestScore + window) - now
    if diff > 0 then
      retryAfter = math.ceil(diff / 1000)
    end
  end
  return { 0, 0, retryAfter }
else
  return { 1, limit - currentCount, 0 }
end
`;

/**
 * Record failure Lua script (increments after a 401 unauthorized attempt).
 */
const SLIDING_WINDOW_RECORD_FAILURE_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local member = ARGV[3]
local clearBefore = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', clearBefore)
redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window + 1000)
local currentCount = redis.call('ZCARD', key)
return currentCount
`;

/**
 * Bounded, expiring in-memory sliding-window store for fallback when Redis is unreachable.
 *
 * NOTE ON FALLBACK LIMITATIONS:
 * In-memory limits are process-local to the single Node.js instance. They are not shared
 * across multi-instance clusters and reset upon server restart. Memory growth is strictly
 * bounded by MAX_KEYS (5,000) and automated periodic garbage collection.
 */
class InMemorySlidingWindowStore {
  constructor(maxKeys = 5000, cleanupIntervalMs = 60000) {
    this.store = new Map(); // key -> Array<number> (timestamps in ms)
    this.maxKeys = maxKeys;

    // Periodic sweep of expired keys to guarantee bounded memory usage
    this.cleanupInterval = setInterval(() => {
      this.evictExpired();
    }, cleanupIntervalMs);

    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  evictExpired(now = Date.now(), maxWindowMs = 900000) {
    const cutoff = now - maxWindowMs;
    for (const [key, timestamps] of this.store.entries()) {
      const active = timestamps.filter(t => t > cutoff);
      if (active.length === 0) {
        this.store.delete(key);
      } else {
        this.store.set(key, active);
      }
    }
  }

  ensureCapacity() {
    if (this.store.size >= this.maxKeys) {
      // Evict oldest inserted key to strictly bound memory
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
  }

  checkAndRecord(key, windowMs, limit, now = Date.now()) {
    const clearBefore = now - windowMs;
    let timestamps = this.store.get(key) || [];
    timestamps = timestamps.filter(t => t > clearBefore);

    if (timestamps.length < limit) {
      this.ensureCapacity();
      timestamps.push(now);
      this.store.set(key, timestamps);
      return {
        allowed: true,
        remaining: limit - timestamps.length,
        retryAfter: Math.ceil(windowMs / 1000),
      };
    } else {
      const oldest = timestamps[0] || now;
      const diff = (oldest + windowMs) - now;
      const retryAfter = diff > 0 ? Math.ceil(diff / 1000) : 1;
      return {
        allowed: false,
        remaining: 0,
        retryAfter,
      };
    }
  }

  checkOnly(key, windowMs, limit, now = Date.now()) {
    const clearBefore = now - windowMs;
    let timestamps = this.store.get(key) || [];
    timestamps = timestamps.filter(t => t > clearBefore);
    this.store.set(key, timestamps);

    if (timestamps.length >= limit) {
      const oldest = timestamps[0] || now;
      const diff = (oldest + windowMs) - now;
      const retryAfter = diff > 0 ? Math.ceil(diff / 1000) : 1;
      return { allowed: false, remaining: 0, retryAfter };
    }
    return { allowed: true, remaining: limit - timestamps.length, retryAfter: 0 };
  }

  recordOnly(key, windowMs, now = Date.now()) {
    const clearBefore = now - windowMs;
    let timestamps = this.store.get(key) || [];
    timestamps = timestamps.filter(t => t > clearBefore);
    this.ensureCapacity();
    timestamps.push(now);
    this.store.set(key, timestamps);
    return timestamps.length;
  }

  reset(key) {
    this.store.delete(key);
  }

  destroy() {
    clearInterval(this.cleanupInterval);
  }
}

// Bounded in-memory fallback instance
export const inMemoryFallback = new InMemorySlidingWindowStore();

let warnedRedisFallback = false;

/**
 * Safely extract normalized client IP.
 * Handles IPv6 mapping (`::ffff:127.0.0.1` -> `127.0.0.1`) and localhost loopbacks.
 */
export function getClientIp(req) {
  let ip = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  if (ip.startsWith('::ffff:')) {
    ip = ip.substring(7);
  } else if (ip === '::1') {
    ip = '127.0.0.1';
  }
  return ip;
}

/**
 * Compute SHA-256 hash of normalized account email.
 * Prevents storing raw credentials or email identifiers in Redis keys.
 */
export function hashAccount(email) {
  if (!email || typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  if (normalized.length === 0) return null;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Execute atomic sliding-window rate limit check and record.
 * Falls back safely to bounded in-memory store if Redis is unavailable.
 *
 * @param {Object} params
 * @param {string} params.key - Redis key
 * @param {number} params.windowMs - Window duration in ms
 * @param {number} params.limit - Max requests in window
 * @returns {Promise<{ allowed: boolean, remaining: number, retryAfter: number }>}
 */
export async function consumeRateLimit({ key, windowMs, limit }) {
  const now = Date.now();
  const member = `${now}:${Math.random().toString(36).substring(2, 9)}`;

  try {
    const client = getRedisClient();
    if (client.status === 'ready' || client.status === 'connect') {
      const result = await client.eval(
        SLIDING_WINDOW_RECORD_LUA,
        1,
        key,
        now,
        windowMs,
        limit,
        member
      );

      const [allowedNum, remaining, retryAfter] = result;
      warnedRedisFallback = false;
      return {
        allowed: allowedNum === 1,
        remaining: Math.max(0, Number(remaining)),
        retryAfter: Number(retryAfter) || 1,
      };
    }
  } catch (err) {
    if (!warnedRedisFallback) {
      console.warn(`[RateLimit Warning] Redis unavailable (${err.message}). Using bounded in-memory rate limiting.`);
      warnedRedisFallback = true;
    }
  }

  // Graceful fallback to bounded in-memory store
  return inMemoryFallback.checkAndRecord(key, windowMs, limit, now);
}

/**
 * Check whether a key is currently blocked by rate limit without incrementing.
 *
 * @param {Object} params
 * @param {string} params.key - Redis key
 * @param {number} params.windowMs - Window duration in ms
 * @param {number} params.limit - Max allowed attempts
 * @returns {Promise<{ allowed: boolean, remaining: number, retryAfter: number }>}
 */
export async function checkRateLimitOnly({ key, windowMs, limit }) {
  const now = Date.now();

  try {
    const client = getRedisClient();
    if (client.status === 'ready' || client.status === 'connect') {
      const result = await client.eval(
        SLIDING_WINDOW_CHECK_ONLY_LUA,
        1,
        key,
        now,
        windowMs,
        limit
      );

      const [allowedNum, remaining, retryAfter] = result;
      return {
        allowed: allowedNum === 1,
        remaining: Math.max(0, Number(remaining)),
        retryAfter: Number(retryAfter) || 1,
      };
    }
  } catch (err) {
    if (!warnedRedisFallback) {
      console.warn(`[RateLimit Warning] Redis unavailable (${err.message}). Using bounded in-memory fallback.`);
      warnedRedisFallback = true;
    }
  }

  return inMemoryFallback.checkOnly(key, windowMs, limit, now);
}

/**
 * Check failed login thresholds prior to running credential validation.
 * Checks:
 * 1. Account+IP failed attempts (5 / 15 min): blocks brute-forcing victim from attacker's IP without locking out victim.
 * 2. IP-wide failed attempts (10 / 15 min): blocks credential stuffing across multiple accounts from single IP.
 *
 * @param {Object} params
 * @param {string} [params.email]
 * @param {string} params.ip
 * @returns {Promise<{ blocked: boolean, retryAfter: number }>}
 */
export async function checkLoginRateLimit({ email, ip }) {
  const windowMs = config.rateLimitLoginFailWindowMs;
  const acctLimit = config.rateLimitLoginFailAcctMax;
  const ipLimit = config.rateLimitLoginFailIpMax;

  // 1. Check IP-wide failure limit
  const ipKey = `trackflow:ratelimit:auth:fail:ip:${ip}`;
  const ipCheck = await checkRateLimitOnly({ key: ipKey, windowMs, limit: ipLimit });
  if (!ipCheck.allowed) {
    return { blocked: true, retryAfter: ipCheck.retryAfter };
  }

  // 2. Check Account+IP failure limit (if email provided)
  const acctHash = hashAccount(email);
  if (acctHash) {
    const acctIpKey = `trackflow:ratelimit:auth:fail:acct_ip:${acctHash}:${ip}`;
    const acctIpCheck = await checkRateLimitOnly({ key: acctIpKey, windowMs, limit: acctLimit });
    if (!acctIpCheck.allowed) {
      return { blocked: true, retryAfter: acctIpCheck.retryAfter };
    }
  }

  return { blocked: false, retryAfter: 0 };
}

/**
 * Record a failed authentication attempt (HTTP 401).
 * Increments the IP failure counter and Account+IP failure counter.
 *
 * @param {Object} params
 * @param {string} [params.email]
 * @param {string} params.ip
 */
export async function recordLoginFailure({ email, ip }) {
  const windowMs = config.rateLimitLoginFailWindowMs;
  const now = Date.now();
  const member = `${now}:${Math.random().toString(36).substring(2, 9)}`;

  const keys = [`trackflow:ratelimit:auth:fail:ip:${ip}`];
  const acctHash = hashAccount(email);
  if (acctHash) {
    keys.push(`trackflow:ratelimit:auth:fail:acct_ip:${acctHash}:${ip}`);
  }

  for (const key of keys) {
    try {
      const client = getRedisClient();
      if (client.status === 'ready' || client.status === 'connect') {
        await client.eval(
          SLIDING_WINDOW_RECORD_FAILURE_LUA,
          1,
          key,
          now,
          windowMs,
          member
        );
        continue;
      }
    } catch (err) {
      // Fall through to in-memory fallback
    }
    inMemoryFallback.recordOnly(key, windowMs, now);
  }
}

/**
 * Reset failed authentication history on successful login (HTTP 200).
 * Clears the Account+IP failure counter for this legitimate user on this IP.
 *
 * @param {Object} params
 * @param {string} params.email
 * @param {string} params.ip
 */
export async function resetLoginFailures({ email, ip }) {
  const acctHash = hashAccount(email);
  if (!acctHash) return;

  const acctIpKey = `trackflow:ratelimit:auth:fail:acct_ip:${acctHash}:${ip}`;

  try {
    const client = getRedisClient();
    if (client.status === 'ready' || client.status === 'connect') {
      await client.del(acctIpKey);
    }
  } catch (err) {
    // Non-fatal, suppress Redis warning
  }

  inMemoryFallback.reset(acctIpKey);
}
