import api from './api';

/**
 * Dispatch API module communicating with TrackFlow Express backend.
 * Endpoints:
 *  - POST /api/dispatch/assign
 */

/**
 * Execute transactional dispatch assignment of driver and vehicle to shipment.
 * @param {Object} payload
 * @param {string} payload.shipmentId - Backend CUID of shipment in CREATED status
 * @param {string} payload.driverId - Backend CUID of driver in AVAILABLE status
 * @param {string} payload.vehicleId - Backend CUID of vehicle in AVAILABLE status
 * @param {string} [payload.actor='Dispatcher'] - Actor performing assignment
 * @returns {Promise<{ success: boolean, data: any, message: string }>}
 */
export async function assignDispatch({
  shipmentId,
  driverId,
  vehicleId,
}) {
  if (!shipmentId || !driverId || !vehicleId) {
    throw new Error('shipmentId, driverId, and vehicleId are required for dispatch assignment.');
  }

  return await api.post('/dispatch/assign', {
    shipmentId,
    driverId,
    vehicleId,
  });
}

export default {
  assignDispatch,
};
