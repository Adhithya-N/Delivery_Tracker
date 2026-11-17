import api from './api';

/**
 * Activity API module communicating with GET /api/activity and GET /api/activity/:id.
 */

/**
 * Fetch paginated list of audit events with optional server-side filters.
 * @param {Object} options
 * @param {number} [options.page=1] - 1-based page index
 * @param {number} [options.limit=10] - records per page
 * @param {string} [options.type] - ActivityType enum (e.g., 'SHIPMENT_CREATED', 'DRIVER_ASSIGNED')
 * @param {string} [options.shipmentId] - filter by shipment CUID
 * @param {string} [options.driverId] - filter by driver CUID
 * @param {string} [options.vehicleId] - filter by vehicle CUID
 * @param {string} [options.search] - text search across description, actor, trackingNumber, driver, vehicle
 * @param {string} [options.sort='desc'] - 'desc' (newest first) or 'asc' (oldest first)
 * @returns {Promise<{ success: boolean, data: any[], pagination: { page: number, limit: number, total: number, totalPages: number } }>}
 */
export async function getActivities({
  page = 1,
  limit = 10,
  type,
  shipmentId,
  driverId,
  vehicleId,
  search,
  sort = 'desc',
} = {}) {
  const params = {
    page,
    limit,
    type: type && type !== 'all' ? type : undefined,
    shipmentId: shipmentId && shipmentId !== 'all' ? shipmentId : undefined,
    driverId: driverId && driverId !== 'all' ? driverId : undefined,
    vehicleId: vehicleId && vehicleId !== 'all' ? vehicleId : undefined,
    search: search && search.trim() ? search.trim() : undefined,
    sort: sort === 'oldest' || sort === 'asc' ? 'asc' : 'desc',
  };

  return await api.get('/activity', params);
}

/**
 * Fetch a single activity record by ID.
 * @param {string} id - Activity CUID
 * @returns {Promise<{ success: boolean, data: any }>}
 */
export async function getActivityById(id) {
  if (!id) throw new Error('Activity ID is required.');
  return await api.get(`/activity/${id}`);
}

export default {
  getActivities,
  getActivityById,
};
