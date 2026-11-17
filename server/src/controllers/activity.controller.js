import * as activityService from '../services/activity.service.js';
import {
  parsePagination,
  validateEnum,
  validateString,
  parseSortOrder,
  ACTIVITY_TYPES,
} from '../utils/validation.js';

/**
 * Controller handling HTTP requests and responses for Activity history.
 */

export async function getActivities(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const type = validateEnum(req.query.type, ACTIVITY_TYPES, 'type');
    const shipmentId = validateString(req.query.shipmentId, 'shipmentId');
    const driverId = validateString(req.query.driverId, 'driverId');
    const vehicleId = validateString(req.query.vehicleId, 'vehicleId');
    const search = validateString(req.query.search, 'search', { maxLength: 100 });
    const order = parseSortOrder(req.query.sort || req.query.order, 'desc');

    const result = await activityService.listActivities({
      page,
      limit,
      skip,
      type,
      shipmentId,
      driverId,
      vehicleId,
      search,
      order,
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

export async function getActivityById(req, res, next) {
  try {
    const id = validateString(req.params.id, 'id', { required: true });
    const activity = await activityService.getActivityById(id);

    res.status(200).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    next(error);
  }
}
