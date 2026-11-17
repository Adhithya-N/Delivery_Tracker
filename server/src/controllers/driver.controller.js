import * as driverService from '../services/driver.service.js';
import {
  parsePagination,
  validateEnum,
  validateString,
  validateInteger,
  DRIVER_STATUSES,
} from '../utils/validation.js';
import { ValidationError } from '../utils/errors.js';

/**
 * Controller handling HTTP requests and responses for Drivers.
 */

export async function getDrivers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const status = validateEnum(req.query.status, DRIVER_STATUSES, 'status');
    const search = validateString(req.query.search, 'search', { maxLength: 100 });

    const result = await driverService.listDrivers({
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

export async function getDriverById(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });
    const driver = await driverService.getDriverById(id);

    res.status(200).json({
      success: true,
      data: driver,
    });
  } catch (error) {
    next(error);
  }
}

export async function createDriver(req, res, next) {
  try {
    const name = validateString(req.body.name, 'name', { required: true, maxLength: 100 });
    const phone = validateString(req.body.phone, 'phone', { maxLength: 30 });
    const licenseNumber = validateString(req.body.licenseNumber, 'licenseNumber', { maxLength: 50 });
    const status = validateEnum(req.body.status, DRIVER_STATUSES, 'status') || 'AVAILABLE';

    let rating = undefined;
    if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== '') {
      const numRating = Number(req.body.rating);
      if (isNaN(numRating) || numRating < 0 || numRating > 5) {
        throw new ValidationError("Field 'rating' must be a numeric value between 0.0 and 5.0.");
      }
      rating = Number(numRating.toFixed(1));
    }

    const completedDeliveries = validateInteger(
      req.body.completedDeliveries,
      'completedDeliveries',
      { min: 0, max: 100000 }
    ) || 0;
    const experience = validateString(req.body.experience, 'experience', { maxLength: 50 });
    const baseCity = validateString(req.body.baseCity, 'baseCity', { maxLength: 100 });

    const driver = await driverService.createDriver({
      name,
      phone,
      licenseNumber,
      status,
      rating,
      completedDeliveries,
      experience,
      baseCity,
    });

    res.status(201).json({
      success: true,
      data: driver,
      message: 'Driver created successfully.',
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDriverStatus(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });

    if (!req.body.status) {
      throw new ValidationError("Field 'status' is required in request body.");
    }

    const status = validateEnum(req.body.status, DRIVER_STATUSES, 'status');
    // Audit actor identity comes directly from authenticated user
    const actor = req.user?.name || 'Fleet Manager';
    const description = validateString(req.body.description, 'description', { maxLength: 255 });

    const updated = await driverService.updateDriverStatus(id, {
      status,
      actor,
      description,
    });

    res.status(200).json({
      success: true,
      data: updated,
      message: `Driver status updated to '${status}'.`,
    });
  } catch (error) {
    next(error);
  }
}
