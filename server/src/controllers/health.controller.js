import prisma from '../config/db.js';
import { getRedisClient } from '../config/redis.js';
import { checkRabbitMQConnection } from '../events/rabbitmq/connection.js';

/**
 * Execute a promise with a bounded timeout in milliseconds.
 * Prevents health checks from blocking or hanging indefinitely.
 */
function withTimeout(promise, timeoutMs = 2000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Operation timed out')), timeoutMs)
    ),
  ]);
}

/**
 * Enhanced dependency health check endpoint handler.
 * Validates real PostgreSQL, Redis, and RabbitMQ connectivity without exposing credentials.
 * GET /api/health
 */
export async function getHealth(req, res) {
  const dependencies = {
    postgres: 'disconnected',
    redis: 'disconnected',
    rabbitmq: 'disconnected',
  };

  // 1. PostgreSQL connectivity check via existing Prisma client singleton
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1 as healthy`, 2000);
    dependencies.postgres = 'connected';
  } catch {
    dependencies.postgres = 'disconnected';
  }

  // 2. Redis connectivity check via existing ioredis singleton
  try {
    const client = getRedisClient();
    if (client.status === 'ready' || client.status === 'connect') {
      const ping = await withTimeout(client.ping(), 2000);
      if (ping === 'PONG') {
        dependencies.redis = 'connected';
      }
    }
  } catch {
    dependencies.redis = 'disconnected';
  }

  // 3. RabbitMQ connectivity check via existing connection and publisher channel
  try {
    const rmq = checkRabbitMQConnection();
    dependencies.rabbitmq = rmq.connected ? 'connected' : 'disconnected';
  } catch {
    dependencies.rabbitmq = 'disconnected';
  }

  const isHealthy =
    dependencies.postgres === 'connected' &&
    dependencies.redis === 'connected' &&
    dependencies.rabbitmq === 'connected';

  const statusCode = isHealthy ? 200 : 503;

  return res.status(statusCode).json({
    status: isHealthy ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    dependencies,
  });
}
