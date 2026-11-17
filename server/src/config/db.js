import { PrismaClient } from '@prisma/client';
import { config } from './env.js';

/**
 * TrackFlow Central Prisma Client Singleton
 * Prevents multiple PrismaClient instances during development restarts.
 */
let prisma;

if (!globalThis.__trackflowPrisma) {
  globalThis.__trackflowPrisma = new PrismaClient({
    log: config.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });
}

prisma = globalThis.__trackflowPrisma;

/**
 * Diagnostic helper to safely test PostgreSQL database connectivity
 * Does not expose connection strings, passwords, or internal credentials.
 * @returns {Promise<{ connected: boolean, message: string }>}
 */
export async function checkDatabaseConnection() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      connected: true,
      message: 'PostgreSQL database connection established successfully.',
    };
  } catch (err) {
    console.warn('[Database Notice] PostgreSQL is unreachable:', err.message);
    return {
      connected: false,
      message: 'Database is currently unreachable. Check DATABASE_URL and service status.',
    };
  }
}

export default prisma;
