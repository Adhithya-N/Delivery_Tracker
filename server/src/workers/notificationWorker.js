import prisma from '../config/db.js';
import {
  getConsumerChannel,
  getPublisherChannel,
  onRabbitMQConnect,
  onRabbitMQDisconnect,
  TOPOLOGY,
} from '../events/rabbitmq/connection.js';

let isConsuming = false;
let consumerTag = null;

// Auto-resume consumer upon reconnection
onRabbitMQConnect(() => {
  startNotificationWorker();
});

// Reset state upon connection drop
onRabbitMQDisconnect(() => {
  isConsuming = false;
  consumerTag = null;
});

const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [5000, 15000, 30000]; // 5s, 15s, 30s

/**
 * Validate incoming event payload structure.
 */
function validateEventMessage(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Malformed message: payload is not an object.');
  }
  if (!payload.eventId || typeof payload.eventId !== 'string') {
    throw new Error('Malformed message: missing or invalid eventId.');
  }
  if (!payload.eventType || typeof payload.eventType !== 'string') {
    throw new Error('Malformed message: missing or invalid eventType.');
  }
  if (!payload.data || typeof payload.data !== 'object') {
    throw new Error('Malformed message: missing data payload.');
  }
  if (!payload.data.shipmentId || typeof payload.data.shipmentId !== 'string') {
    throw new Error('Malformed message: missing data.shipmentId.');
  }
}

/**
 * Handle poison message or exhausted retries by routing to Dead Letter Queue.
 */
async function sendToDLQ(message, reason, rawMsg, channel) {
  const pubChannel = getPublisherChannel() || channel;
  const content = Buffer.from(JSON.stringify({
    ...message,
    dlqMetadata: {
      reason,
      deadLetteredAt: new Date().toISOString(),
      retryCount: message?.metadata?.retryCount || 0,
    },
  }));

  const published = pubChannel.sendToQueue(TOPOLOGY.QUEUE_DLQ, content, {
    persistent: true,
    contentType: 'application/json',
  });

  if (published && pubChannel.waitForConfirms) {
    await pubChannel.waitForConfirms();
  }

  console.error(`[DLQ Alert] Poison message routed to DLQ: eventId=${message?.eventId || 'unknown'} reason="${reason}"`);

  // Safely acknowledge original message from main queue
  channel.ack(rawMsg);
}

/**
 * Schedule a delayed retry via RabbitMQ Retry Queue with TTL.
 */
async function scheduleRetry(message, rawMsg, channel) {
  const retryCount = (message?.metadata?.retryCount || 0) + 1;
  const delayMs = RETRY_DELAYS_MS[retryCount - 1] || 30000;

  const retryMessage = {
    ...message,
    metadata: {
      ...message.metadata,
      retryCount,
      lastRetryAt: new Date().toISOString(),
    },
  };

  const pubChannel = getPublisherChannel() || channel;
  const content = Buffer.from(JSON.stringify(retryMessage));

  // Publish to retry exchange with message TTL
  const published = pubChannel.publish(
    TOPOLOGY.EXCHANGE_RETRY,
    TOPOLOGY.ROUTING_KEY_RETRY,
    content,
    {
      persistent: true,
      contentType: 'application/json',
      expiration: String(delayMs),
      headers: {
        'x-retry-count': retryCount,
      },
    }
  );

  if (!published) {
    throw new Error('Failed to enqueue retry message (buffer full).');
  }

  if (pubChannel.waitForConfirms) {
    await pubChannel.waitForConfirms();
  }

  console.warn(
    `[RabbitMQ Retry] Scheduled retry ${retryCount}/${MAX_RETRIES} for eventId=${message.eventId} (delay: ${delayMs}ms)`
  );

  // Acknowledge original message ONLY after confirming replacement publication
  channel.ack(rawMsg);
}

/**
 * Process a single lifecycle event message.
 */
async function processMessage(msg, channel) {
  if (!msg) return;

  let payload = null;
  try {
    payload = JSON.parse(msg.content.toString());
  } catch (parseErr) {
    console.error('[Consumer Error] Non-JSON payload received. Routing to DLQ.');
    await sendToDLQ({ rawContent: msg.content.toString() }, `Invalid JSON: ${parseErr.message}`, msg, channel);
    return;
  }

  // Schema validation
  try {
    validateEventMessage(payload);
  } catch (valErr) {
    console.error(`[Consumer Error] Payload validation failed for eventId=${payload?.eventId}: ${valErr.message}`);
    await sendToDLQ(payload, `Validation Error: ${valErr.message}`, msg, channel);
    return;
  }

  const { eventId, data, metadata } = payload;
  const currentRetryCount = metadata?.retryCount || 0;

  try {
    // -------------------------------------------------------------------------
    // Atomic Consumer Processing: Deduplication + Side Effects in one transaction
    // -------------------------------------------------------------------------
    await prisma.$transaction(async (tx) => {
      // 1. Insert into processed_events (enforces durable deduplication)
      try {
        await tx.processedEvent.create({
          data: {
            eventId,
            consumer: 'notificationWorker',
          },
        });
      } catch (insertErr) {
        // Unique constraint violation (P2002 on eventId) indicates an already-processed duplicate
        if (insertErr.code === 'P2002') {
          console.log(`[Idempotent Skip] Event already processed: eventId=${eventId}`);
          return; // Early return inside tx
        }
        throw insertErr;
      }

      // 2. Focused Consumer Business Logic: Operational Delay Alert Workflow
      if (data.currentStatus === 'DELAYED') {
        await tx.activity.create({
          data: {
            type: 'VEHICLE_ALERT',
            description: `Operational Delay Alert: Shipment ${data.trackingNumber} delayed on route ${data.origin || 'Origin'} → ${data.destination || 'Destination'}${data.notes ? ` (${data.notes})` : ''}`,
            actor: 'NotificationWorker',
            shipmentId: data.shipmentId,
            driverId: data.driver?.id || null,
            vehicleId: data.vehicle?.id || null,
            metadata: {
              eventId,
              correlationId: payload.correlationId,
              severity: data.priority === 'HIGH' ? 'CRITICAL' : 'WARNING',
              delayEscalatedAt: new Date().toISOString(),
              notes: data.notes || null,
            },
          },
        });
        console.log(`[Notification Worker] Created operational delay alert for shipment ${data.trackingNumber} (eventId=${eventId})`);
      } else {
        console.log(`[Notification Worker] Processed lifecycle event for shipment ${data.trackingNumber} (status: ${data.currentStatus}, eventId=${eventId})`);
      }
    });

    // Successfully processed: manually acknowledge message
    channel.ack(msg);
  } catch (err) {
    console.error(`[Consumer Error] Processing failed for eventId=${eventId}: ${err.message}`);

    if (currentRetryCount < MAX_RETRIES) {
      try {
        await scheduleRetry(payload, msg, channel);
      } catch (retryErr) {
        console.error(`[Consumer Fatal] Failed to schedule retry for eventId=${eventId}: ${retryErr.message}`);
        // Do NOT ack: let RabbitMQ redeliver or handle according to broker policies
        channel.nack(msg, false, true);
      }
    } else {
      console.error(`[Consumer Exceeded] Max retries (${MAX_RETRIES}) reached for eventId=${eventId}. Moving to DLQ.`);
      await sendToDLQ(payload, `Max retries (${MAX_RETRIES}) exceeded: ${err.message}`, msg, channel);
    }
  }
}

/**
 * Start the notification consumer worker.
 */
export async function startNotificationWorker() {
  if (isConsuming) return;

  const channel = getConsumerChannel();
  if (!channel) {
    // If channel is not yet available, retry shortly
    setTimeout(startNotificationWorker, 2000);
    return;
  }

  try {
    isConsuming = true;
    const { consumerTag: tag } = await channel.consume(
      TOPOLOGY.QUEUE_MAIN,
      (msg) => {
        processMessage(msg, channel).catch((err) => {
          console.error('[Consumer Unhandled Error]:', err.message);
        });
      },
      { noAck: false }
    );

    consumerTag = tag;
    console.log(`[Notification Worker] Active and listening on queue: ${TOPOLOGY.QUEUE_MAIN} (tag: ${consumerTag})`);
  } catch (err) {
    isConsuming = false;
    console.warn(`[Notification Worker Warning] Failed to start consumer: ${err.message}. Retrying...`);
    setTimeout(startNotificationWorker, 3000);
  }
}

/**
 * Stop the notification consumer worker.
 */
export async function stopNotificationWorker() {
  if (!isConsuming) return;
  const channel = getConsumerChannel();
  if (channel && consumerTag) {
    try {
      await channel.cancel(consumerTag);
    } catch {}
  }
  isConsuming = false;
  consumerTag = null;
  console.log('[Notification Worker] Consumer stopped.');
}
