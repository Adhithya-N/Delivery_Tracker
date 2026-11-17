import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { verifyToken } from '../utils/jwt.js';
import { UnauthorizedError, ForbiddenError } from '../utils/errors.js';

/**
 * Authentication middleware.
 * Verifies Bearer JWT, validates token expiration/signature,
 * and attaches database-backed user identity to req.user.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication token required. Expected format: Bearer <token>.');
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      throw new UnauthorizedError('Authentication token cannot be blank.');
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (tokenError) {
      if (tokenError instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedError('Authentication token has expired. Please log in again.');
      }
      throw new UnauthorizedError('Invalid authentication token.');
    }

    const userId = decoded.userId || decoded.sub;
    if (!userId) {
      throw new UnauthorizedError('Authentication token is missing required subject claim.');
    }

    // Load active user from database
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('Authenticated account no longer exists.');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Authenticated account is inactive. Please contact an administrator.');
    }

    // Attach safe database identity
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Role-based authorization middleware factory.
 * Enforces that req.user possesses at least one of the specified roles.
 *
 * @param {...string} allowedRoles - Required UserRole enums (e.g. 'ADMIN', 'OPERATIONS')
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required before checking role authorization.'));
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Access forbidden. Required role: ${allowedRoles.join(' or ')}. Your role: ${req.user.role}.`
        )
      );
    }

    next();
  };
}
