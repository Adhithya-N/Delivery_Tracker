import { config } from '../config/env.js';

/**
 * Centralized error handling middleware.
 * Ensures uniform JSON error responses and protects internal database/stack traces.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Handle express JSON body parsing errors
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400 && 'body' in err)) {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  }

  // Handle Prisma Known Request Errors
  if (err.code) {
    switch (err.code) {
      case 'P2002': {
        statusCode = 409;
        const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : String(err.meta?.target || '');
        if (target.includes('driverId') || target.includes('shipments_active_driver_unique_idx')) {
          message = 'Driver is already assigned to another active shipment.';
        } else if (target.includes('vehicleId') || target.includes('shipments_active_vehicle_unique_idx')) {
          message = 'Vehicle is already assigned to another active shipment.';
        } else {
          message = `A record with this ${target || 'field'} already exists.`;
        }
        break;
      }
      case 'P2025': {
        statusCode = 404;
        message = err.meta?.cause || 'Record not found.';
        break;
      }
      case 'P2003': {
        statusCode = 400;
        message = 'Foreign key constraint violation. Referenced record does not exist.';
        break;
      }
      case 'P2034': {
        statusCode = 409;
        message = 'Transaction write conflict or serialization failure. Please retry.';
        break;
      }
      default:
        // Generic database error without leaking internals
        if (err.code.startsWith('P')) {
          statusCode = 400;
          message = 'Database operation failed due to invalid input.';
        }
        break;
    }
  }

  // Log error on server console (safe for debugging)
  if (statusCode >= 500) {
    console.error(`[Server Error] ${req.method} ${req.originalUrl}:`, err);
  } else {
    console.warn(`[Client Error] ${req.method} ${req.originalUrl} (${statusCode}):`, message);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(config.nodeEnv === 'development' && statusCode >= 500 && { stack: err.stack }),
  });
}
