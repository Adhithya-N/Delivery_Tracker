import * as shipmentService from '../services/shipment.service.js';
import { broadcastShipmentUpdate } from '../socket/index.js';
import {
  parsePagination,
  validateEnum,
  validateString,
  validateDate,
  SHIPMENT_STATUSES,
  PRIORITIES,
} from '../utils/validation.js';
import { ValidationError } from '../utils/errors.js';

/**
 * Controller handling HTTP requests and responses for Shipments.
 */

export async function getShipments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const status = validateEnum(req.query.status, SHIPMENT_STATUSES, 'status');
    const priority = validateEnum(req.query.priority, PRIORITIES, 'priority');
    const search = validateString(req.query.search, 'search', { maxLength: 100 });

    const result = await shipmentService.listShipments({
      page,
      limit,
      skip,
      status,
      priority,
      search,
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getShipmentById(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });
    const shipment = await shipmentService.getShipmentById(id);

    res.status(200).json({
      success: true,
      data: shipment,
    });
  } catch (error) {
    next(error);
  }
}

export async function createShipment(req, res, next) {
  try {
    const origin = validateString(req.body.origin, 'origin', { required: true, maxLength: 150 });
    const destination = validateString(req.body.destination, 'destination', { required: true, maxLength: 150 });
    const trackingNumber = validateString(req.body.trackingNumber, 'trackingNumber', { minLength: 3, maxLength: 50 });
    const priority = validateEnum(req.body.priority, PRIORITIES, 'priority') || 'MEDIUM';
    const weight = validateString(req.body.weight, 'weight', { maxLength: 50 });
    const estimatedDelivery = validateDate(req.body.estimatedDelivery, 'estimatedDelivery');
    const driverId = validateString(req.body.driverId, 'driverId');
    const vehicleId = validateString(req.body.vehicleId, 'vehicleId');
    // Audit actor identity comes directly from authenticated user
    const actor = req.user?.name || 'Dispatcher';

    const shipment = await shipmentService.createShipment({
      origin,
      destination,
      trackingNumber,
      priority,
      weight,
      estimatedDelivery,
      driverId,
      vehicleId,
      actor,
    });

    res.status(201).json({
      success: true,
      data: shipment,
      message: 'Shipment created successfully.',
    });
  } catch (error) {
    next(error);
  }
}

export async function updateShipmentStatus(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });

    if (!req.body.status) {
      throw new ValidationError("Field 'status' is required in request body.");
    }

    const status = validateEnum(req.body.status, SHIPMENT_STATUSES, 'status');
    // Audit actor identity comes directly from authenticated user
    const actor = req.user?.name || 'Dispatcher';
    const description = validateString(req.body.description, 'description', { maxLength: 255 });
    const notes = validateString(req.body.notes, 'notes', { maxLength: 255 });

    const updated = await shipmentService.updateShipmentStatus(id, {
      status,
      actor,
      description,
      notes,
    });

    // Broadcast lifecycle update to shipment room subscribers after commit
    try {
      broadcastShipmentUpdate(updated.id, {
        shipmentId: updated.id,
        trackingNumber: updated.trackingNumber,
        previousStatus: updated.previousStatus,
        status: updated.status,
        timestamp: new Date().toISOString(),
        description: updated.description || `Shipment ${updated.trackingNumber} status updated to ${updated.status}`,
        driver: updated.driver ? { id: updated.driver.id, name: updated.driver.name } : null,
        vehicle: updated.vehicle ? { id: updated.vehicle.id, registrationNumber: updated.vehicle.registrationNumber } : null,
      });
    } catch (broadcastErr) {
      console.error('[Socket Broadcast Warning] Failed to broadcast shipment status update:', broadcastErr.message);
    }

    res.status(200).json({
      success: true,
      data: updated,
      message: `Shipment status updated to '${status}'.`,
    });
  } catch (error) {
    next(error);
  }
}
