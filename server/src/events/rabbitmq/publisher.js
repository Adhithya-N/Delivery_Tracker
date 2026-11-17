import { getPublisherChannel, TOPOLOGY } from './connection.js';

/**
 * Publish a message to RabbitMQ with publisher confirms.
 * Guarantees that RabbitMQ has persisted the message before resolving.
 *
 * @param {string} exchange - Target exchange
 * @param {string} routingKey - Routing key
 * @param {object} message - Message payload object
 * @param {object} [options] - AMQP publication options
 * @returns {Promise<boolean>} True if confirmed by broker
 */
export async function publishEvent(exchange, routingKey, message, options = {}) {
  const channel = getPublisherChannel();
  if (!channel) {
    throw new Error('RabbitMQ publisher channel is unavailable (broker offline).');
  }

  const content = Buffer.from(JSON.stringify(message));
  const publishOptions = {
    persistent: true,
    contentType: 'application/json',
    messageId: message.eventId,
    timestamp: Date.now(),
    ...options,
  };

  const sent = channel.publish(exchange, routingKey, content, publishOptions);
  if (!sent) {
    throw new Error('RabbitMQ channel buffer is full (backpressure).');
  }

  // Await broker confirmation
  await channel.waitForConfirms();
  return true;
}

/**
 * Publish a lifecycle event to the main events topic exchange.
 */
export async function publishLifecycleEvent(routingKey, message) {
  return await publishEvent(TOPOLOGY.EXCHANGE_EVENTS, routingKey, message);
}
