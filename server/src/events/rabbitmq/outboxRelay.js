import prisma from '../../config/db.js';
import { publishLifecycleEvent } from './publisher.js';
import { getRoutingKeyForStatus } from '../contracts/shipmentEvents.js';
import { getPublisherChannel, onRabbitMQConnect } from './connection.js';

let isRunning = false;
let isProcessing = false;
let relayTimer = null;

// Trigger immediate drain upon broker connection
onRabbitMQConnect(() => {
  triggerOutboxRelay();
});

const parsedPollInterval = parseInt(process.env.OUTBOX_POLL_INTERVAL_MS, 10);
const POLL_INTERVAL_MS = Number.isInteger(parsedPollInterval) && parsedPollInterval > 0 ? parsedPollInterval : 2000;
const BATCH_SIZE = 50;
const STALE_CLAIM_SECONDS = 60;

/**
 * Claim a batch of pending or stale-claimed outbox records in a short transaction.
 * Uses FOR UPDATE SKIP LOCKED to prevent concurrent publishers from contending.
 */
async function claimOutboxBatch() {
  return await prisma.$transaction(
    async (tx) => {
      const claimQuery = await tx.$queryRaw`
        WITH claimable AS (
          SELECT id
          FROM outbox_events
          WHERE status = 'PENDING'::"OutboxStatus"
             OR (status = 'CLAIMED'::"OutboxStatus" AND "claimedAt" < NOW() - (${STALE_CLAIM_SECONDS} || ' seconds')::INTERVAL)
          ORDER BY "createdAt" ASC
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE outbox_events
        SET status = 'CLAIMED'::"OutboxStatus", "claimedAt" = NOW()
        WHERE id IN (SELECT id FROM claimable)
        RETURNING id, "eventId", "eventType", "aggregateId", payload;
      `;

      return claimQuery;
    },
    { timeout: 5000 }
  );
}

/**
 * Process and publish claimed outbox records.
 */
export async function processOutboxBatch() {
  if (isProcessing) return;

  // Do not claim outbox records if broker is currently offline
  const channel = getPublisherChannel();
  if (!channel) {
    return;
  }

  isProcessing = true;

  try {
    const claimedRecords = await claimOutboxBatch();
    if (!claimedRecords || claimedRecords.length === 0) {
      return;
    }

    for (const record of claimedRecords) {
      try {
        const payload = typeof record.payload === 'string' ? JSON.parse(record.payload) : record.payload;
        const status = payload?.data?.currentStatus || 'UNKNOWN';
        const routingKey = getRoutingKeyForStatus(status);

        // Publish to RabbitMQ topic exchange with publisher confirms
        await publishLifecycleEvent(routingKey, payload);

        // Short transaction: Mark PUBLISHED
        await prisma.outboxEvent.update({
          where: { id: record.id },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
            lastError: null,
          },
        });

        console.log(`[Outbox Relay] Published & Confirmed: eventId=${record.eventId} routingKey=${routingKey}`);
      } catch (publishErr) {
        console.warn(`[Outbox Relay Warning] Failed to publish eventId=${record.eventId}: ${publishErr.message}`);

        // Return to PENDING with incremented retryCount and error details
        await prisma.outboxEvent.update({
          where: { id: record.id },
          data: {
            status: 'PENDING',
            retryCount: { increment: 1 },
            lastError: publishErr.message || 'Publication error',
          },
        }).catch((dbErr) => {
          console.error('[Outbox Relay DB Error]:', dbErr.message);
        });
      }
    }
  } catch (err) {
    // Expected when database is busy or broker is offline
    if (!err.message?.includes('unavailable')) {
      console.warn('[Outbox Relay Loop Warning]:', err.message);
    }
  } finally {
    isProcessing = false;
  }
}

/**
 * Trigger an immediate outbox processing pass (e.g. right after a DB commit).
 */
export function triggerOutboxRelay() {
  setImmediate(() => {
    processOutboxBatch().catch(() => {});
  });
}

/**
 * Start background outbox polling loop.
 */
export function startOutboxRelay() {
  if (isRunning) return;
  isRunning = true;

  // Run initial pass
  processOutboxBatch().catch(() => {});

  relayTimer = setInterval(() => {
    processOutboxBatch().catch(() => {});
  }, POLL_INTERVAL_MS);

  console.log(`[Outbox Relay Daemon] Started polling loop (interval: ${POLL_INTERVAL_MS}ms).`);
}

/**
 * Stop background outbox polling loop.
 */
export function stopOutboxRelay() {
  isRunning = false;
  if (relayTimer) {
    clearInterval(relayTimer);
    relayTimer = null;
  }
  console.log('[Outbox Relay Daemon] Stopped.');
}
