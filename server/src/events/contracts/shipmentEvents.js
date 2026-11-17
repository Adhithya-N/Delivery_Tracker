import crypto from 'node:crypto';

/**
 * Event Types emitted across TrackFlow.
 */
export const EVENT_TYPES = {
  SHIPMENT_CREATED: 'SHIPMENT_CREATED',
  SHIPMENT_ASSIGNED: 'SHIPMENT_ASSIGNED',
  SHIPMENT_STATUS_CHANGED: 'SHIPMENT_STATUS_CHANGED',
};

/**
 * Standard routing keys for Topic Exchange.
 */
export const ROUTING_KEYS = {
  CREATED: 'shipment.lifecycle.created',
  ASSIGNED: 'shipment.lifecycle.assigned',
  IN_TRANSIT: 'shipment.lifecycle.in_transit',
  DELAYED: 'shipment.lifecycle.delayed',
  DELIVERED: 'shipment.lifecycle.delivered',
};

/**
 * Map status to standard routing key.
 */
export function getRoutingKeyForStatus(status) {
  switch (status) {
    case 'CREATED':
      return ROUTING_KEYS.CREATED;
    case 'ASSIGNED':
      return ROUTING_KEYS.ASSIGNED;
    case 'IN_TRANSIT':
      return ROUTING_KEYS.IN_TRANSIT;
    case 'DELAYED':
      return ROUTING_KEYS.DELAYED;
    case 'DELIVERED':
      return ROUTING_KEYS.DELIVERED;
    default:
      return `shipment.lifecycle.${status?.toLowerCase() || 'unknown'}`;
  }
}

/**
 * Factory function to create a versioned, standardized lifecycle event payload.
 */
export function createShipmentLifecycleEvent({
  eventType,
  aggregateId,
  trackingNumber,
  previousStatus,
  currentStatus,
  priority,
  origin,
  destination,
  driver,
  vehicle,
  actor,
  notes,
  correlationId,
}) {
  const eventId = `evt_${crypto.randomUUID()}`;
  const timestamp = new Date().toISOString();

  return {
    eventId,
    eventType: eventType || EVENT_TYPES.SHIPMENT_STATUS_CHANGED,
    version: '1.0',
    timestamp,
    correlationId: correlationId || `req_${crypto.randomUUID()}`,
    aggregateId,
    data: {
      shipmentId: aggregateId,
      trackingNumber,
      previousStatus: previousStatus || null,
      currentStatus,
      priority: priority || 'MEDIUM',
      origin: origin || null,
      destination: destination || null,
      driver: driver
        ? {
            id: driver.id,
            name: driver.name,
          }
        : null,
      vehicle: vehicle
        ? {
            id: vehicle.id,
            registrationNumber: vehicle.registrationNumber,
          }
        : null,
      actor: actor || 'Dispatcher',
      notes: notes || null,
    },
    metadata: {
      source: 'trackflow-server',
      retryCount: 0,
    },
  };
}
