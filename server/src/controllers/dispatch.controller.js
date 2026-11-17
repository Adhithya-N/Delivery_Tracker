import * as dispatchService from '../services/dispatch.service.js';
import { broadcastShipmentUpdate } from '../socket/index.js';
import { validateString } from '../utils/validation.js';

/**
 * Controller handling HTTP requests for dispatch assignment operations.
 */
export async function assignDispatch(req, res, next) {
  try {
    const shipmentId = validateString(req.body.shipmentId, 'shipmentId', { required: true });
    const driverId = validateString(req.body.driverId, 'driverId', { required: true });
    const vehicleId = validateString(req.body.vehicleId, 'vehicleId', { required: true });
    // Audit actor identity comes directly from authenticated user
    const actor = req.user?.name || 'Dispatcher';

    const updatedShipment = await dispatchService.assignDispatch({
      shipmentId,
      driverId,
      vehicleId,
      actor,
    });

    // Broadcast assignment update to shipment room subscribers after commit
    try {
      broadcastShipmentUpdate(updatedShipment.id, {
        shipmentId: updatedShipment.id,
        trackingNumber: updatedShipment.trackingNumber,
        previousStatus: 'CREATED',
        status: updatedShipment.status,
        timestamp: new Date().toISOString(),
        description: `Driver ${updatedShipment.driver?.name} and Vehicle ${updatedShipment.vehicle?.registrationNumber} assigned to Shipment ${updatedShipment.trackingNumber}`,
        driver: updatedShipment.driver
          ? {
              id: updatedShipment.driver.id,
              name: updatedShipment.driver.name,
              phone: updatedShipment.driver.phone,
            }
          : null,
        vehicle: updatedShipment.vehicle
          ? {
              id: updatedShipment.vehicle.id,
              registrationNumber: updatedShipment.vehicle.registrationNumber,
              type: updatedShipment.vehicle.type,
            }
          : null,
      });
    } catch (broadcastErr) {
      console.error('[Socket Broadcast Warning] Failed to broadcast dispatch update:', broadcastErr.message);
    }

    res.status(200).json({
      success: true,
      data: updatedShipment,
      message: 'Dispatch assignment completed successfully.',
    });
  } catch (error) {
    next(error);
  }
}
