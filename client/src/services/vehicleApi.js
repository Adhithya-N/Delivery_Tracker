import api from './api';

/**
 * Vehicle API module communicating with TrackFlow Express backend.
 * Endpoints:
 *  - GET /api/vehicles
 *  - GET /api/vehicles/:id
 *  - POST /api/vehicles
 *  - PATCH /api/vehicles/:id/status
 */

/**
 * Fetch paginated list of vehicles with optional server-side filters.
 * @param {Object} options
 * @param {number} [options.page=1]
 * @param {number} [options.limit=10]
 * @param {string} [options.status] - AVAILABLE, IN_TRANSIT, MAINTENANCE, OFF_DUTY
 * @param {string} [options.search] - registration number or type search string
 * @returns {Promise<{ success: boolean, data: any[], pagination: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export async function getVehicles({
  page = 1,
  limit = 10,
  status,
  search,
} = {}) {
  const params = {
    page,
    limit,
    status: status && status !== 'all' ? status : undefined,
    search: search && search.trim() ? search.trim() : undefined,
  };

  return await api.get('/vehicles', params);
}

/**
 * Fetch single vehicle by backend CUID, including shipments and activity history.
 * @param {string} id - Backend CUID
 * @returns {Promise<{ success: boolean, data: any }>}
 */
export async function getVehicleById(id) {
  if (!id) throw new Error('Vehicle ID is required.');
  return await api.get(`/vehicles/${id}`);
}

/**
 * Create a new vehicle in the database.
 * @param {Object} payload
 * @param {string} payload.registrationNumber - required plate number
 * @param {string} payload.type - required vehicle classification
 * @param {string} [payload.status='AVAILABLE']
 * @param {string} [payload.capacity]
 * @param {number} [payload.fuelLevel]
 * @param {string} [payload.currentLocation]
 * @param {string} [payload.lastServiceDate]
 * @param {string} [payload.notes]
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function createVehicle(payload) {
  return await api.post('/vehicles', payload);
}

/**
 * Update vehicle status through the backend status endpoint.
 * @param {string} id - Backend CUID
 * @param {Object} data
 * @param {string} data.status - Target status (AVAILABLE, IN_TRANSIT, MAINTENANCE, OFF_DUTY)
 * @param {string} [data.actor] - Fleet Manager name
 * @param {string} [data.description] - Custom audit description
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function updateVehicleStatus(id, { status, actor, description } = {}) {
  if (!id) throw new Error('Vehicle ID is required.');
  return await api.patch(`/vehicles/${id}/status`, {
    status,
    actor,
    description,
  });
}

export default {
  getVehicles,
  getVehicleById,
  createVehicle,
  updateVehicleStatus,
};
