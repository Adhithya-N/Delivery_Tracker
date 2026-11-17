import api from './api';

/**
 * Shipment API module communicating with TrackFlow Express backend.
 * Endpoints:
 *  - GET /api/shipments
 *  - GET /api/shipments/:id
 *  - POST /api/shipments
 *  - PATCH /api/shipments/:id/status
 */

/**
 * Fetch paginated list of shipments with supported server-side filters.
 * @param {Object} options
 * @param {number} [options.page=1] - 1-based page index
 * @param {number} [options.limit=10] - records per page (1..100)
 * @param {string} [options.status] - backend status enum (CREATED, ASSIGNED, IN_TRANSIT, DELAYED, DELIVERED)
 * @param {string} [options.priority] - backend priority enum (LOW, MEDIUM, HIGH)
 * @param {string} [options.search] - search string matching trackingNumber, origin, destination
 * @returns {Promise<{ success: boolean, data: any[], pagination: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export async function getShipments({
  page = 1,
  limit = 10,
  status,
  priority,
  search,
} = {}) {
  const params = {
    page,
    limit,
    status: status && status !== 'all' ? status : undefined,
    priority: priority && priority !== 'all' ? priority : undefined,
    search: search && search.trim() ? search.trim() : undefined,
  };

  return await api.get('/shipments', params);
}

/**
 * Fetch a single shipment by its backend ID, including driver, vehicle, and activities.
 * @param {string} id - Backend CUID
 * @returns {Promise<{ success: boolean, data: any }>}
 */
export async function getShipmentById(id) {
  if (!id) {
    throw new Error('Shipment ID is required.');
  }
  return await api.get(`/shipments/${id}`);
}

/**
 * Create a new shipment in the database.
 * @param {Object} payload
 * @param {string} payload.origin - required origin city
 * @param {string} payload.destination - required destination city
 * @param {string} [payload.trackingNumber] - optional custom tracking code (e.g. TRK-9901)
 * @param {string} [payload.priority='MEDIUM'] - LOW, MEDIUM, or HIGH
 * @param {string} [payload.weight] - cargo weight (e.g. '850 kg')
 * @param {string} [payload.estimatedDelivery] - ISO date string
 * @param {string} [payload.driverId] - optional assigned driver ID
 * @param {string} [payload.vehicleId] - optional assigned vehicle ID
 * @param {string} [payload.actor='Dispatcher'] - actor name
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function createShipment(payload) {
  return await api.post('/shipments', payload);
}

/**
 * Update shipment status through the backend status transition endpoint.
 * @param {string} id - Backend CUID
 * @param {Object} data
 * @param {string} data.status - Target status (CREATED, ASSIGNED, IN_TRANSIT, DELAYED, DELIVERED)
 * @param {string} [data.actor] - Dispatcher or driver updating the status
 * @param {string} [data.description] - Custom event description
 * @param {string} [data.notes] - Optional context or delay reason
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function updateShipmentStatus(id, { status, actor, description, notes } = {}) {
  if (!id) {
    throw new Error('Shipment ID is required.');
  }
  return await api.patch(`/shipments/${id}/status`, {
    status,
    actor,
    description,
    notes,
  });
}

export default {
  getShipments,
  getShipmentById,
  createShipment,
  updateShipmentStatus,
};
