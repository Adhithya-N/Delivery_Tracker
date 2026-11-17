/**
 * Real-Time Socket.IO event name constants and room naming utilities for TrackFlow.
 * Defines the real-time contract for shipment tracking, status updates, and telemetry.
 */

export const SOCKET_EVENTS = {
  // Client -> Server events
  SHIPMENT_JOIN: 'shipment:join',
  SHIPMENT_LEAVE: 'shipment:leave',

  // Server -> Client events
  SHIPMENT_JOINED: 'shipment:joined',
  SHIPMENT_LEFT: 'shipment:left',
  SHIPMENT_UPDATE: 'shipment:update',
  SHIPMENT_LOCATION: 'shipment:location',
  SHIPMENT_ERROR: 'shipment:error',
};

/**
 * Standardized shipment room naming convention: shipment:<shipmentId>
 *
 * @param {string} shipmentId - Unique CUID of the shipment
 * @returns {string} Room identifier string
 */
export function getShipmentRoom(shipmentId) {
  return `shipment:${shipmentId}`;
}

/**
 * Extract canonical shipment ID from a standardized shipment room string.
 *
 * @param {string} roomName - Room identifier string (e.g. 'shipment:cmv...')
 * @returns {string | null} Canonical shipment ID or null if not a shipment room
 */
export function parseShipmentRoomId(roomName) {
  if (typeof roomName === 'string' && roomName.startsWith('shipment:')) {
    return roomName.slice(9);
  }
  return null;
}
