import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import prisma from '../config/db.js';
import { verifyToken } from '../utils/jwt.js';
import { SOCKET_EVENTS, getShipmentRoom } from './events.js';

let io = null;

/**
 * Initialize Socket.IO on top of the HTTP server.
 * Configures CORS, handshake authentication, and shipment room listeners.
 *
 * @param {import('http').Server} httpServer - Node.js HTTP server instance
 * @returns {Server} Initialized Socket.IO server instance
 */
export function initSocket(httpServer) {
  if (io) {
    return io;
  }

  io = new Server(httpServer, {
    cors: {
      origin: config.clientUrl,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    // Prevent fallback to polling if websockets are preferred, but allow standard upgrade
    transports: ['websocket', 'polling'],
  });

  // ─── Handshake Authentication Middleware ───
  io.use(async (socket, next) => {
    try {
      // Tokens must only be provided via socket.handshake.auth.token
      // Query parameters are deliberately rejected to prevent token leakage in server logs
      const token = socket.handshake.auth?.token;

      if (!token || typeof token !== 'string') {
        return next(new Error('Authentication error: Access token required in auth payload'));
      }

      const trimmedToken = token.trim();
      if (!trimmedToken) {
        return next(new Error('Authentication error: Access token cannot be empty'));
      }

      let decoded;
      try {
        decoded = verifyToken(trimmedToken);
      } catch (err) {
        if (err instanceof jwt.TokenExpiredError) {
          return next(new Error('Authentication error: Token expired'));
        }
        return next(new Error('Authentication error: Invalid token'));
      }

      const userId = decoded.userId || decoded.sub;
      if (!userId) {
        return next(new Error('Authentication error: Missing subject claim in token'));
      }

      // Verify user against PostgreSQL database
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
        return next(new Error('Authentication error: User account not found'));
      }

      if (!user.isActive) {
        return next(new Error('Authentication error: User account is inactive'));
      }

      // Attach authoritative server-derived identity to the socket instance
      socket.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      };

      next();
    } catch {
      next(new Error('Authentication error: Handshake verification failed'));
    }
  });

  // ─── Connection and Event Handlers ───
  io.on('connection', (socket) => {
    // 1. Shipment room join handler
    socket.on(SOCKET_EVENTS.SHIPMENT_JOIN, async (data, ack) => {
      try {
        // Enforce RBAC: Only ADMIN and OPERATIONS are authorized
        if (!['ADMIN', 'OPERATIONS'].includes(socket.user?.role)) {
          const forbiddenError = {
            success: false,
            code: 'FORBIDDEN',
            shipmentId: data?.shipmentId || null,
            message: 'Forbidden: Insufficient role permissions to access shipment tracking.',
          };
          socket.emit(SOCKET_EVENTS.SHIPMENT_ERROR, forbiddenError);
          if (typeof ack === 'function') ack(forbiddenError);
          return;
        }

        const rawId = data?.shipmentId;
        if (!rawId || typeof rawId !== 'string') {
          const invalidError = {
            success: false,
            code: 'INVALID_REQUEST',
            shipmentId: null,
            message: 'Invalid request: Non-empty string shipmentId is required.',
          };
          socket.emit(SOCKET_EVENTS.SHIPMENT_ERROR, invalidError);
          if (typeof ack === 'function') ack(invalidError);
          return;
        }

        const shipmentId = rawId.trim();
        if (shipmentId.length > 100) {
          const invalidLengthError = {
            success: false,
            code: 'INVALID_REQUEST',
            shipmentId,
            message: 'Invalid request: shipmentId exceeds maximum allowable length.',
          };
          socket.emit(SOCKET_EVENTS.SHIPMENT_ERROR, invalidLengthError);
          if (typeof ack === 'function') ack(invalidLengthError);
          return;
        }

        // Verify that the shipment exists in PostgreSQL (lookup by CUID ID or tracking number)
        const shipment = await prisma.shipment.findFirst({
          where: {
            OR: [
              { id: shipmentId },
              { trackingNumber: shipmentId },
            ],
          },
          select: {
            id: true,
            trackingNumber: true,
            status: true,
          },
        });

        if (!shipment) {
          const notFoundError = {
            success: false,
            code: 'NOT_FOUND',
            shipmentId,
            message: `Shipment with ID or tracking number '${shipmentId}' not found.`,
          };
          socket.emit(SOCKET_EVENTS.SHIPMENT_ERROR, notFoundError);
          if (typeof ack === 'function') ack(notFoundError);
          return;
        }

        // Join the isolated shipment room using canonical CUID
        const room = getShipmentRoom(shipment.id);
        socket.join(room);

        const responsePayload = {
          success: true,
          room,
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          status: shipment.status,
        };

        if (typeof ack === 'function') {
          ack(responsePayload);
        }

        socket.emit(SOCKET_EVENTS.SHIPMENT_JOINED, responsePayload);
      } catch (err) {
        console.error('[Socket Join Error]', err.message);
        const internalError = {
          success: false,
          code: 'INTERNAL_ERROR',
          shipmentId: data?.shipmentId || null,
          message: 'Internal server error while joining shipment room.',
        };
        socket.emit(SOCKET_EVENTS.SHIPMENT_ERROR, internalError);
        if (typeof ack === 'function') {
          ack(internalError);
        }
      }
    });

    // 2. Shipment room leave handler
    socket.on(SOCKET_EVENTS.SHIPMENT_LEAVE, async (data, ack) => {
      const rawId = data?.shipmentId;
      if (rawId && typeof rawId === 'string') {
        const shipmentId = rawId.trim();
        // Resolve canonical room if known
        let canonicalId = shipmentId;
        try {
          const matched = await prisma.shipment.findFirst({
            where: {
              OR: [{ id: shipmentId }, { trackingNumber: shipmentId }],
            },
            select: { id: true },
          });
          if (matched) canonicalId = matched.id;
        } catch {
          // Fall back to direct ID
        }

        const room = getShipmentRoom(canonicalId);
        socket.leave(room);

        const leavePayload = {
          success: true,
          room,
          shipmentId: canonicalId,
        };

        if (typeof ack === 'function') {
          ack(leavePayload);
        }

        socket.emit(SOCKET_EVENTS.SHIPMENT_LEFT, leavePayload);
      }
    });
  });

  return io;
}

/**
 * Broadcast an authoritative shipment lifecycle update to its dedicated room subscribers.
 * Only called after the database transaction has committed.
 *
 * @param {string} shipmentId - Canonical shipment ID
 * @param {object} payload - Update details (status, previousStatus, timestamp, description, driver, vehicle)
 */
export function broadcastShipmentUpdate(shipmentId, payload) {
  if (!io) return;
  const room = getShipmentRoom(shipmentId);
  io.to(room).emit(SOCKET_EVENTS.SHIPMENT_UPDATE, {
    ...payload,
    shipmentId,
  });
}

/**
 * Broadcast a simulated GPS telemetry update to the corresponding shipment room.
 *
 * @param {string} shipmentId - Canonical shipment ID
 * @param {object} payload - Telemetry details (latitude, longitude, speedKmh, heading, timestamp)
 */
export function broadcastShipmentLocation(shipmentId, payload) {
  if (!io) return;
  const room = getShipmentRoom(shipmentId);
  io.to(room).emit(SOCKET_EVENTS.SHIPMENT_LOCATION, {
    ...payload,
    shipmentId,
    source: 'SIMULATED',
  });
}

/**
 * Access the active Socket.IO server instance.
 *
 * @returns {Server} The initialized Socket.IO server
 */
export function getIO() {
  if (!io) {
    throw new Error('[Socket Error] Socket.IO has not been initialized. Call initSocket(httpServer) first.');
  }
  return io;
}

/**
 * Cleanly close all socket connections and the Socket.IO server.
 *
 * @returns {Promise<void>}
 */
export async function closeSocket() {
  if (io) {
    await new Promise((resolve) => {
      io.close(() => {
        io = null;
        resolve();
      });
    });
  }
}
