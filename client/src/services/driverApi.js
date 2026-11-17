import api from './api';

/**
 * Driver API module communicating with TrackFlow Express backend.
 * Endpoints:
 *  - GET /api/drivers
 *  - GET /api/drivers/:id
 *  - POST /api/drivers
 *  - PATCH /api/drivers/:id/status
 */

/**
 * Fetch paginated list of drivers with optional server-side filters.
 * @param {Object} options
 * @param {number} [options.page=1]
 * @param {number} [options.limit=10]
 * @param {string} [options.status] - AVAILABLE, ON_TRIP, OFF_DUTY
 * @param {string} [options.search] - driver name search string
 * @returns {Promise<{ success: boolean, data: any[], pagination: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export async function getDrivers({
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

  return await api.get('/drivers', params);
}

/**
 * Fetch single driver by backend CUID, including shipments and activity history.
 * @param {string} id - Backend CUID
 * @returns {Promise<{ success: boolean, data: any }>}
 */
export async function getDriverById(id) {
  if (!id) throw new Error('Driver ID is required.');
  return await api.get(`/drivers/${id}`);
}

/**
 * Create a new driver in the database.
 * @param {Object} payload
 * @param {string} payload.name - required driver name
 * @param {string} [payload.phone]
 * @param {string} [payload.licenseNumber]
 * @param {string} [payload.status='AVAILABLE']
 * @param {number} [payload.rating]
 * @param {number} [payload.completedDeliveries]
 * @param {string} [payload.experience]
 * @param {string} [payload.baseCity]
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function createDriver(payload) {
  return await api.post('/drivers', payload);
}

/**
 * Update driver status through the backend status endpoint.
 * @param {string} id - Backend CUID
 * @param {Object} data
 * @param {string} data.status - Target status (AVAILABLE, ON_TRIP, OFF_DUTY)
 * @param {string} [data.actor] - Fleet Manager name
 * @param {string} [data.description] - Custom audit description
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function updateDriverStatus(id, { status, actor, description } = {}) {
  if (!id) throw new Error('Driver ID is required.');
  return await api.patch(`/drivers/${id}/status`, {
    status,
    actor,
    description,
  });
}

export default {
  getDrivers,
  getDriverById,
  createDriver,
  updateDriverStatus,
};
