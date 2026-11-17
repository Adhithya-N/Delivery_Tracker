import Redis from 'ioredis';
import { config } from './env.js';

let redisClient = null;
let isConnected = false;

/**
 * Configure and initialize central Redis client singleton.
 * Uses bounded exponential backoff reconnection and non-blocking offline queues.
 */
function createRedisClient() {
  const url = config.redisUrl;

  const client = new Redis(url, {
    // Prevent commands from buffering in memory indefinitely when Redis is disconnected
    enableOfflineQueue: false,
    // Fail quickly on individual command timeouts during disconnections
    maxRetriesPerRequest: 1,
    // Bounded exponential reconnect strategy capped at 3 seconds
    retryStrategy(times) {
      const delay = Math.min(times * 200, 3000);
      return delay;
    },
    // Prevent unhandled promise rejections during auto-reconnect
    lazyConnect: true,
  });

  client.on('connect', () => {
    isConnected = true;
    console.log('[Redis Ready] Connected to Redis cache service.');
  });

  client.on('ready', () => {
    isConnected = true;
  });

  client.on('error', (err) => {
    isConnected = false;
    // Suppress noisy ECONNREFUSED logs during expected broker maintenance
    if (err.code === 'ECONNREFUSED') {
      console.warn('[Redis Warning] Redis is currently unreachable. Caching & rate-limiting will degrade gracefully.');
    } else {
      console.warn(`[Redis Notice] Client error: ${err.message}`);
    }
  });

  client.on('close', () => {
    isConnected = false;
  });

  return client;
}

/**
 * Get or initialize the Redis client singleton.
 * @returns {Redis} Active ioredis client
 */
export function getRedisClient() {
  if (!redisClient) {
    redisClient = createRedisClient();
  }
  return redisClient;
}

/**
 * Explicit startup connection initialization.
 */
export async function initRedis() {
  const client = getRedisClient();
  try {
    await client.connect();
  } catch (err) {
    // Non-fatal: log warning and let background retry strategy handle connection
    console.warn(`[Redis Warning] Initial connection deferred (${err.message}). Application will fail-open.`);
  }
  return client;
}

/**
 * Diagnostic helper to safely check Redis connectivity without exposing credentials.
 * @returns {Promise<{ connected: boolean, message: string }>}
 */
export async function checkRedisConnection() {
  const client = getRedisClient();
  try {
    if (client.status === 'wait') {
      await client.connect();
    }
    const ping = await client.ping();
    return {
      connected: ping === 'PONG',
      message: ping === 'PONG' ? 'Redis connected and responsive (PONG).' : 'Unexpected ping response.',
    };
  } catch (err) {
    return {
      connected: false,
      message: `Redis unreachable: ${err.message}`,
    };
  }
}

/**
 * Gracefully close Redis client connection during server shutdown.
 */
export async function closeRedis() {
  if (redisClient) {
    try {
      await redisClient.quit();
      console.log('[Redis] Client connection cleanly terminated.');
    } catch (err) {
      console.error('[Redis Shutdown Error]:', err.message);
    } finally {
      redisClient = null;
      isConnected = false;
    }
  }
}

export default getRedisClient();
