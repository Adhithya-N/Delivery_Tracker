import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

const portNumber = parseInt(process.env.PORT, 10);

export const config = {
  port: Number.isInteger(portNumber) && portNumber > 0 ? portNumber : 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  appName: 'TrackFlow',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 12,
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD || '',
  seedOpsPassword: process.env.SEED_OPS_PASSWORD || '',
  rabbitmqUrl: process.env.RABBITMQ_URL || `amqp://${process.env.RABBITMQ_DEFAULT_USER || 'trackflow_user'}:${process.env.RABBITMQ_DEFAULT_PASS || 'trackflow_dev_secret'}@localhost:5672`,
  rabbitmqUser: process.env.RABBITMQ_DEFAULT_USER || 'trackflow_user',
  rabbitmqPass: process.env.RABBITMQ_DEFAULT_PASS || 'trackflow_dev_secret',
  redisUrl: process.env.REDIS_URL || `redis://:${process.env.REDIS_PASSWORD || 'trackflow_dev_redis_secret'}@localhost:6379`,
  redisPassword: process.env.REDIS_PASSWORD || 'trackflow_dev_redis_secret',
  // Reverse proxy IP resolution setting
  trustProxy: process.env.TRUST_PROXY
    ? (process.env.TRUST_PROXY === 'true' ? true : (process.env.TRUST_PROXY === 'false' ? false : (isNaN(process.env.TRUST_PROXY) ? process.env.TRUST_PROXY : parseInt(process.env.TRUST_PROXY, 10))))
    : 'loopback',
  // Rate limiting configurations
  rateLimitApiWindowMs: parseInt(process.env.RATE_LIMIT_API_WINDOW_MS, 10) || 60000,
  rateLimitApiMax: parseInt(process.env.RATE_LIMIT_API_MAX, 10) || 120,
  rateLimitAuthWindowMs: parseInt(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 10) || 60000,
  rateLimitAuthMax: parseInt(process.env.RATE_LIMIT_AUTH_MAX, 10) || 20,
  rateLimitLoginFailWindowMs: parseInt(process.env.RATE_LIMIT_LOGIN_FAIL_WINDOW_MS, 10) || 900000, // 15 minutes
  rateLimitLoginFailAcctMax: parseInt(process.env.RATE_LIMIT_LOGIN_FAIL_ACCT_MAX, 10) || 5,
  rateLimitLoginFailIpMax: parseInt(process.env.RATE_LIMIT_LOGIN_FAIL_IP_MAX, 10) || 10,
};

// Validate critical configuration
if (config.port <= 0 || config.port > 65535) {
  throw new Error(`[Configuration Error] Invalid PORT specified: ${process.env.PORT}`);
}

if (config.nodeEnv === 'production') {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length > 0) {
    throw new Error(
      `[Configuration Error] Missing required production environment variable(s): ${missing.join(', ')}`
    );
  }
}
