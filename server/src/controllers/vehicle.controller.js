import * as vehicleService from '../services/vehicle.service.js';
import {
  parsePagination,
  validateEnum,
  validateString,
  validateInteger,
  validateDate,
  VEHICLE_STATUSES,
} from '../utils/validation.js';
import { ValidationError } from '../utils/errors.js';

/**
 * Controller handling HTTP requests and responses for Vehicles.
 */

export async function getVehicles(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const status = validateEnum(req.query.status, VEHICLE_STATUSES, 'status');
    const search = validateString(req.query.search, 'search', { maxLength: 100 });

    const result = await vehicleService.listVehicles({
      page,
      limit,
      skip,
      status,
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

export async function getVehicleById(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });
    const vehicle = await vehicleService.getVehicleById(id);

    res.status(200).json({
      success: true,
      data: vehicle,
    });
  } catch (error) {
    next(error);
  }
}

export async function createVehicle(req, res, next) {
  try {
    const registrationNumber = validateString(
      req.body.registrationNumber,
      'registrationNumber',
      { required: true, minLength: 3, maxLength: 50 }
    );
    const type = validateString(req.body.type, 'type', { required: true, maxLength: 50 });
    const status = validateEnum(req.body.status, VEHICLE_STATUSES, 'status') || 'AVAILABLE';

    // Note: capacity is kept as a string in schema (e.g. '10 Ton', '4 Ton')
    const capacity = validateString(req.body.capacity, 'capacity', { maxLength: 50 });

    const fuelLevel = validateInteger(req.body.fuelLevel, 'fuelLevel', { min: 0, max: 100 });
    const currentLocation = validateString(req.body.currentLocation, 'currentLocation', { maxLength: 100 });
    const lastServiceDate = validateDate(req.body.lastServiceDate, 'lastServiceDate');
    const notes = validateString(req.body.notes, 'notes', { maxLength: 255 });

    const vehicle = await vehicleService.createVehicle({
      registrationNumber,
      type,
      status,
      capacity,
      fuelLevel,
      currentLocation,
      lastServiceDate,
      notes,
    });

    res.status(201).json({
      success: true,
      data: vehicle,
      message: 'Vehicle created successfully.',
    });
  } catch (error) {
    next(error);
  }
}

export async function updateVehicleStatus(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });

    if (!req.body.status) {
      throw new ValidationError("Field 'status' is required in request body.");
    }

    const status = validateEnum(req.body.status, VEHICLE_STATUSES, 'status');
    // Audit actor identity comes directly from authenticated user
    const actor = req.user?.name || 'Fleet Manager';
    const description = validateString(req.body.description, 'description', { maxLength: 255 });

    const updated = await vehicleService.updateVehicleStatus(id, {
      status,
      actor,
      description,
    });

    res.status(200).json({
      success: true,
      data: updated,
      message: `Vehicle status updated to '${status}'.`,
    });
  } catch (error) {
    next(error);
  }
}
