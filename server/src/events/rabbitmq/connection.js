import amqp from 'amqplib';
import { config } from '../../config/env.js';

let connection = null;
let publisherChannel = null;
let consumerChannel = null;
let isConnecting = false;
let reconnectTimer = null;
let reconnectAttempt = 0;

export const TOPOLOGY = {
  EXCHANGE_EVENTS: 'trackflow.events',
  EXCHANGE_DLX: 'trackflow.events.dlx',
  EXCHANGE_RETRY: 'trackflow.notifications.retry.exchange',
  QUEUE_MAIN: 'trackflow.notifications.queue',
  QUEUE_DLQ: 'trackflow.notifications.dlq',
  QUEUE_RETRY: 'trackflow.notifications.retry.queue',
  ROUTING_KEY_EVENTS_PATTERN: 'shipment.lifecycle.*',
  ROUTING_KEY_RETRY: 'shipment.lifecycle.retry',
};

/**
 * Assert durable exchanges, queues, and DLQ bindings.
 */
async function assertTopology(ch) {
  // 1. Topic exchange for domain events
  await ch.assertExchange(TOPOLOGY.EXCHANGE_EVENTS, 'topic', { durable: true });

  // 2. Dead Letter Exchange (fanout)
  await ch.assertExchange(TOPOLOGY.EXCHANGE_DLX, 'fanout', { durable: true });

  // 3. Direct exchange for delayed retries
  await ch.assertExchange(TOPOLOGY.EXCHANGE_RETRY, 'direct', { durable: true });

  // 4. Dead Letter Queue for poison messages
  await ch.assertQueue(TOPOLOGY.QUEUE_DLQ, { durable: true });
  await ch.bindQueue(TOPOLOGY.QUEUE_DLQ, TOPOLOGY.EXCHANGE_DLX, '');

  // 5. Main Notifications Queue with DLX configuration
  await ch.assertQueue(TOPOLOGY.QUEUE_MAIN, {
    durable: true,
    deadLetterExchange: TOPOLOGY.EXCHANGE_DLX,
  });
  await ch.bindQueue(TOPOLOGY.QUEUE_MAIN, TOPOLOGY.EXCHANGE_EVENTS, TOPOLOGY.ROUTING_KEY_EVENTS_PATTERN);
  await ch.bindQueue(TOPOLOGY.QUEUE_MAIN, TOPOLOGY.EXCHANGE_EVENTS, TOPOLOGY.ROUTING_KEY_RETRY);

  // 6. Retry Queue (when TTL expires, auto-routes back to main events exchange)
  await ch.assertQueue(TOPOLOGY.QUEUE_RETRY, {
    durable: true,
    deadLetterExchange: TOPOLOGY.EXCHANGE_EVENTS,
    deadLetterRoutingKey: TOPOLOGY.ROUTING_KEY_RETRY,
  });
  await ch.bindQueue(TOPOLOGY.QUEUE_RETRY, TOPOLOGY.EXCHANGE_RETRY, TOPOLOGY.ROUTING_KEY_RETRY);
}

/**
 * Initialize RabbitMQ connection and channels with auto-reconnection.
 */
export async function initRabbitMQ() {
  if (connection || isConnecting) {
    return;
  }

  isConnecting = true;

  try {
    const url = config.rabbitmqUrl;
    connection = await amqp.connect(url);
    reconnectAttempt = 0;

    connection.on('error', (err) => {
      console.error('[RabbitMQ Connection Error]:', err.message);
    });

    connection.on('close', () => {
      console.warn('[RabbitMQ Warning]: Connection closed. Scheduling reconnection...');
      cleanup();
      scheduleReconnect();
    });

    // Create publisher confirm channel
    publisherChannel = await connection.createConfirmChannel();

    // Create separate consumer channel with prefetch
    consumerChannel = await connection.createChannel();
    await consumerChannel.prefetch(10);

    // Setup durable topology
    await assertTopology(publisherChannel);

    console.log('[RabbitMQ Ready] Connected to broker and asserted durable topology.');

    for (const cb of onConnectCallbacks) {
      try {
        cb();
      } catch (cbErr) {
        console.error('[RabbitMQ Connect Callback Error]:', cbErr.message);
      }
    }
  } catch (err) {
    console.warn(`[RabbitMQ Warning] Failed to connect to broker (${err.message}). Scheduling retry...`);
    cleanup();
    scheduleReconnect();
  } finally {
    isConnecting = false;
  }
}

const onConnectCallbacks = [];
const onDisconnectCallbacks = [];

export function onRabbitMQConnect(cb) {
  onConnectCallbacks.push(cb);
}

export function onRabbitMQDisconnect(cb) {
  onDisconnectCallbacks.push(cb);
}

function cleanup() {
  connection = null;
  publisherChannel = null;
  consumerChannel = null;
  for (const cb of onDisconnectCallbacks) {
    try {
      cb();
    } catch (cbErr) {
      console.error('[RabbitMQ Disconnect Callback Error]:', cbErr.message);
    }
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;

  reconnectAttempt++;
  const delayMs = Math.min(1000 * Math.pow(2, reconnectAttempt - 1), 30000);
  console.log(`[RabbitMQ Info] Reconnecting in ${delayMs}ms (attempt ${reconnectAttempt})...`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    await initRabbitMQ();
  }, delayMs);
}

/**
 * Get the active publisher confirm channel (or null if disconnected).
 */
export function getPublisherChannel() {
  return publisherChannel;
}

/**
 * Get the active consumer channel (or null if disconnected).
 */
export function getConsumerChannel() {
  return consumerChannel;
}

/**
 * Diagnostic helper to check RabbitMQ connection status.
 * @returns {{ connected: boolean, status: string }}
 */
export function checkRabbitMQConnection() {
  const isConnected = Boolean(connection && publisherChannel);
  return {
    connected: isConnected,
    status: isConnected ? 'connected' : 'disconnected',
  };
}

/**
 * Gracefully close channels and connection.
 */
export async function closeRabbitMQ() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  try {
    if (publisherChannel) {
      await publisherChannel.close();
    }
    if (consumerChannel) {
      await consumerChannel.close();
    }
    if (connection) {
      await connection.close();
      console.log('[RabbitMQ Closed] AMQP connection closed cleanly.');
    }
  } catch (err) {
    console.error('[RabbitMQ Shutdown Warning]:', err.message);
  } finally {
    cleanup();
  }
}
