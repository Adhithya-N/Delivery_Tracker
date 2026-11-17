import { ValidationError } from './errors.js';

export const SHIPMENT_STATUSES = ['CREATED', 'ASSIGNED', 'IN_TRANSIT', 'DELAYED', 'DELIVERED'];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];
export const DRIVER_STATUSES = ['AVAILABLE', 'ON_TRIP', 'OFF_DUTY'];
export const VEHICLE_STATUSES = ['AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OFF_DUTY'];
export const ACTIVITY_TYPES = [
  'SHIPMENT_CREATED',
  'STATUS_CHANGE',
  'DRIVER_ASSIGNED',
  'DELIVERY_COMPLETED',
  'VEHICLE_ALERT',
  'SYSTEM_NOTICE',
];

/**
 * Valid shipment state transition matrix.
 * Represents realistic logistics lifecycle progression.
 */
export const SHIPMENT_TRANSITIONS = {
  CREATED: ['ASSIGNED', 'IN_TRANSIT', 'DELAYED'],
  ASSIGNED: ['CREATED', 'IN_TRANSIT', 'DELAYED'],
  IN_TRANSIT: ['DELAYED', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED'],
  DELIVERED: [], // Terminal delivery state
};

/**
 * Parse sort order ('asc' | 'desc'), default 'desc'.
 */
export function parseSortOrder(value, defaultOrder = 'desc') {
  if (!value) return defaultOrder;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'asc' || normalized === 'oldest') return 'asc';
  if (normalized === 'desc' || normalized === 'newest') return 'desc';
  throw new ValidationError("Parameter 'sort' or 'order' must be 'asc' (oldest) or 'desc' (newest).");
}


/**
 * Parse and validate pagination parameters.
 * Defaults: page = 1, limit = 10 (max 100).
 */
export function parsePagination(query = {}) {
  const rawPage = query.page !== undefined ? query.page : '1';
  const rawLimit = query.limit !== undefined ? query.limit : '10';

  const page = Number(rawPage);
  const limit = Number(rawLimit);

  if (!Number.isInteger(page) || page < 1) {
    throw new ValidationError("Parameter 'page' must be a positive integer greater than or equal to 1.");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ValidationError("Parameter 'limit' must be an integer between 1 and 100.");
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

/**
 * Validate and normalize enum values.
 */
export function validateEnum(value, allowedValues, fieldName = 'value') {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new ValidationError(`Field '${fieldName}' must be a string.`);
  }

  // Normalize case (e.g., 'in_transit' -> 'IN_TRANSIT', 'In Transit' -> 'IN_TRANSIT')
  const normalized = value.trim().toUpperCase().replace(/\s+/g, '_');

  if (!allowedValues.includes(normalized)) {
    throw new ValidationError(
      `Invalid ${fieldName}: '${value}'. Allowed values are: ${allowedValues.join(', ')}.`
    );
  }

  return normalized;
}

/**
 * Validate string fields with length limits.
 */
export function validateString(value, fieldName, { required = false, minLength = 1, maxLength = 255 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw new ValidationError(`Field '${fieldName}' is required.`);
    }
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new ValidationError(`Field '${fieldName}' must be a string.`);
  }

  const trimmed = value.trim();

  if (required && trimmed.length === 0) {
    throw new ValidationError(`Field '${fieldName}' cannot be empty.`);
  }

  if (trimmed.length < minLength) {
    throw new ValidationError(`Field '${fieldName}' must be at least ${minLength} characters.`);
  }

  if (trimmed.length > maxLength) {
    throw new ValidationError(`Field '${fieldName}' cannot exceed ${maxLength} characters.`);
  }

  return trimmed;
}

/**
 * Validate integer values.
 */
export function validateInteger(value, fieldName, { required = false, min = 0, max = 100 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw new ValidationError(`Field '${fieldName}' is required.`);
    }
    return undefined;
  }

  const num = Number(value);

  if (!Number.isInteger(num)) {
    throw new ValidationError(`Field '${fieldName}' must be an integer.`);
  }

  if (num < min || num > max) {
    throw new ValidationError(`Field '${fieldName}' must be between ${min} and ${max}.`);
  }

  return num;
}

/**
 * Validate ISO date string.
 */
export function validateDate(value, fieldName, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw new ValidationError(`Field '${fieldName}' is required.`);
    }
    return undefined;
  }

  const date = new Date(value);
  if (isNaN(date.getTime())) {
    throw new ValidationError(`Field '${fieldName}' must be a valid ISO date timestamp.`);
  }

  return date;
}

/**
 * Validate shipment status transition rules.
 */
export function validateShipmentStatusTransition(currentStatus, targetStatus) {
  if (currentStatus === targetStatus) {
    return; // No-op
  }

  if (currentStatus === 'DELIVERED') {
    throw new ValidationError('Shipment is already DELIVERED and cannot undergo further status transitions.');
  }

  const allowed = SHIPMENT_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    throw new ValidationError(
      `Invalid shipment status transition from '${currentStatus}' to '${targetStatus}'. Allowed next states: ${allowed.join(', ') || 'None'}.`
    );
  }
}

/**
 * Generate a standard TrackFlow tracking number: TRK-XXXX
 */
export function generateTrackingNumber() {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `TRK-${randomSuffix}`;
}
