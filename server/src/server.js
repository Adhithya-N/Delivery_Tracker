import http from 'node:http';
import app from './app.js';
import { config } from './config/env.js';
import { initSocket, closeSocket } from './socket/index.js';
import { startGpsSimulator, stopGpsSimulator } from './socket/gpsSimulator.js';
import { initRabbitMQ, closeRabbitMQ } from './events/rabbitmq/connection.js';
import { startOutboxRelay, stopOutboxRelay } from './events/rabbitmq/outboxRelay.js';
import { startNotificationWorker, stopNotificationWorker } from './workers/notificationWorker.js';
import { initRedis, closeRedis } from './config/redis.js';

// Create central Node.js HTTP server wrapping the Express application
const httpServer = http.createServer(app);

// Attach Socket.IO server with shared CORS configuration and handshake authentication
const io = initSocket(httpServer);

// Start bounded, simulated GPS telemetry loop for active shipments
startGpsSimulator(io);

// Start Outbox Relay daemon (scans outbox_events independently using SKIP LOCKED)
startOutboxRelay();

// Initialize Redis client connection
initRedis().catch((err) => {
  console.warn('[Redis Boot Warning] Initial Redis connection deferred:', err.message);
});

// Initialize RabbitMQ connection and launch notification consumer worker
initRabbitMQ()
  .then(() => {
    startNotificationWorker();
  })
  .catch((err) => {
    console.warn('[RabbitMQ Boot Warning] Initial broker connection deferred:', err.message);
  });

httpServer.listen(config.port, () => {
  console.log(`[TrackFlow Server] Environment: ${config.nodeEnv}`);
  console.log(`[TrackFlow Server] HTTP & Socket.IO listening on http://localhost:${config.port}`);
  console.log(`[TrackFlow Server] CORS configured for: ${config.clientUrl}`);
});

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[Startup Error] Port ${config.port} is already in use.`);
  } else {
    console.error('[Startup Error] Failed to start server:', err.message || err);
  }
  process.exit(1);
});

// Graceful shutdown handling
async function shutdown(signal) {
  console.log(`\n[TrackFlow Server] Shutting down gracefully (${signal})...`);

  // Stop outbox relay polling
  try {
    stopOutboxRelay();
  } catch (err) {
    console.error('[Shutdown Notice] Error stopping outbox relay:', err.message);
  }

  // Stop notification consumer worker
  try {
    await stopNotificationWorker();
  } catch (err) {
    console.error('[Shutdown Notice] Error stopping notification worker:', err.message);
  }

  // Close RabbitMQ channels and connection
  try {
    await closeRabbitMQ();
    console.log('[TrackFlow Server] RabbitMQ connection closed.');
  } catch (err) {
    console.error('[Shutdown Notice] Error closing RabbitMQ:', err.message);
  }

  // Close Redis client connection
  try {
    await closeRedis();
  } catch (err) {
    console.error('[Shutdown Notice] Error closing Redis client:', err.message);
  }

  // Clear simulator background loop timers
  try {
    stopGpsSimulator();
  } catch (err) {
    console.error('[Shutdown Notice] Error stopping GPS simulator:', err.message);
  }

  try {
    await closeSocket();
    console.log('[TrackFlow Server] Socket.IO connections closed.');
  } catch (err) {
    console.error('[Shutdown Notice] Error closing Socket.IO:', err.message);
  }

  httpServer.close(() => {
    console.log('[TrackFlow Server] HTTP server closed.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
