import prisma from '../config/db.js';
import { NotFoundError, ConflictError, ValidationError } from '../utils/errors.js';
import {
  createShipmentLifecycleEvent,
  EVENT_TYPES,
} from '../events/contracts/shipmentEvents.js';
import { triggerOutboxRelay } from '../events/rabbitmq/outboxRelay.js';
import { invalidateDashboardSummary } from './cache.service.js';

/**
 * Execute an operation with bounded exponential backoff retries for transient
 * PostgreSQL serialization failures (40001) or deadlocks (40P01).
 */
async function withRetry(operation, maxRetries = 3) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await operation();
    } catch (error) {
      attempt++;
      const isTransient =
        error.code === 'P2034' || // Prisma transaction conflict
        error.code === '40001' || // PostgreSQL serialization failure
        error.code === '40P01';   // PostgreSQL deadlock detected

      if (isTransient && attempt < maxRetries) {
        const delayMs = attempt * 50;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
}

/**
 * Service handling transactional dispatch assignment with row-level concurrency locking.
 */
export async function assignDispatch({ shipmentId, driverId, vehicleId, actor }) {
  if (!shipmentId || !driverId || !vehicleId) {
    throw new ValidationError('Fields shipmentId, driverId, and vehicleId are all required.');
  }

  const result = await withRetry(async () => {
    return await prisma.$transaction(
      async (tx) => {
        // ---------------------------------------------------------------------
        // Step 1: Strict consistent row-locking order (Shipment -> Driver -> Vehicle)
        // Acquiring FOR UPDATE exclusive locks guarantees concurrent requests block
        // and serialize cleanly without race conditions or deadlocks.
        // ---------------------------------------------------------------------

        // 1.1 Lock Shipment (supports lookup by canonical CUID or unique trackingNumber)
        const lockedShipments = await tx.$queryRaw`
          SELECT id, status, "driverId", "vehicleId", "trackingNumber", origin, destination
          FROM shipments
          WHERE id = ${shipmentId} OR "trackingNumber" = ${shipmentId}
          FOR UPDATE
        `;

        if (!lockedShipments || lockedShipments.length === 0) {
          throw new NotFoundError(`Shipment with identifier '${shipmentId}' not found.`);
        }
        const shipment = lockedShipments[0];

        // 1.2 Lock Driver
        const lockedDrivers = await tx.$queryRaw`
          SELECT id, status, name, phone
          FROM drivers
          WHERE id = ${driverId}
          FOR UPDATE
        `;

        if (!lockedDrivers || lockedDrivers.length === 0) {
          throw new NotFoundError(`Driver with ID '${driverId}' not found.`);
        }
        const driver = lockedDrivers[0];

        // 1.3 Lock Vehicle
        const lockedVehicles = await tx.$queryRaw`
          SELECT id, status, "registrationNumber", type
          FROM vehicles
          WHERE id = ${vehicleId}
          FOR UPDATE
        `;

        if (!lockedVehicles || lockedVehicles.length === 0) {
          throw new NotFoundError(`Vehicle with ID '${vehicleId}' not found.`);
        }
        const vehicle = lockedVehicles[0];

        // ---------------------------------------------------------------------
        // Step 2: In-Transaction Business Eligibility Verification
        // ---------------------------------------------------------------------

        // Shipment must be in 'CREATED' status to be newly dispatched
        if (shipment.status !== 'CREATED') {
          throw new ConflictError(
            `Shipment '${shipment.trackingNumber}' cannot be assigned because its current status is '${shipment.status}' (only 'CREATED' shipments are eligible for dispatch).`
          );
        }

        // Shipment must not already have a driver or vehicle
        if (shipment.driverId || shipment.vehicleId) {
          throw new ConflictError(
            `Shipment '${shipment.trackingNumber}' already has assigned resources (driver: ${shipment.driverId || 'none'}, vehicle: ${shipment.vehicleId || 'none'}).`
          );
        }

        // Driver must be AVAILABLE
        if (driver.status !== 'AVAILABLE') {
          throw new ConflictError(
            `Driver '${driver.name}' is currently unavailable (status: '${driver.status}', expected 'AVAILABLE').`
          );
        }

        // Vehicle must be AVAILABLE
        if (vehicle.status !== 'AVAILABLE') {
          throw new ConflictError(
            `Vehicle '${vehicle.registrationNumber}' is currently unavailable (status: '${vehicle.status}', expected 'AVAILABLE').`
          );
        }

        // ---------------------------------------------------------------------
        // Step 3: Check for Active Conflicting Assignments
        // Active statuses: ASSIGNED, IN_TRANSIT, DELAYED
        // ---------------------------------------------------------------------
        const activeDriverShipment = await tx.shipment.findFirst({
          where: {
            driverId,
            status: { in: ['ASSIGNED', 'IN_TRANSIT', 'DELAYED'] },
          },
          select: { id: true, trackingNumber: true, status: true },
        });

        if (activeDriverShipment) {
          throw new ConflictError(
            `Driver '${driver.name}' is already assigned to active shipment '${activeDriverShipment.trackingNumber}' (status: '${activeDriverShipment.status}').`
          );
        }

        const activeVehicleShipment = await tx.shipment.findFirst({
          where: {
            vehicleId,
            status: { in: ['ASSIGNED', 'IN_TRANSIT', 'DELAYED'] },
          },
          select: { id: true, trackingNumber: true, status: true },
        });

        if (activeVehicleShipment) {
          throw new ConflictError(
            `Vehicle '${vehicle.registrationNumber}' is already assigned to active shipment '${activeVehicleShipment.trackingNumber}' (status: '${activeVehicleShipment.status}').`
          );
        }

        // ---------------------------------------------------------------------
        // Step 4: Atomic State Claim and Updates
        // ---------------------------------------------------------------------

        // 4.1 Claim Driver: AVAILABLE -> ON_TRIP
        const driverClaim = await tx.driver.updateMany({
          where: { id: driverId, status: 'AVAILABLE' },
          data: { status: 'ON_TRIP' },
        });

        if (driverClaim.count === 0) {
          throw new ConflictError(`Driver '${driver.name}' could not be claimed (state changed concurrently).`);
        }

        // 4.2 Claim Vehicle: AVAILABLE -> IN_TRANSIT
        const vehicleClaim = await tx.vehicle.updateMany({
          where: { id: vehicleId, status: 'AVAILABLE' },
          data: { status: 'IN_TRANSIT' },
        });

        if (vehicleClaim.count === 0) {
          throw new ConflictError(`Vehicle '${vehicle.registrationNumber}' could not be claimed (state changed concurrently).`);
        }

        // 4.3 Update Shipment: CREATED -> ASSIGNED with linked driver and vehicle
        const updatedShipment = await tx.shipment.update({
          where: { id: shipment.id },
          data: {
            status: 'ASSIGNED',
            driverId,
            vehicleId,
          },
          include: {
            driver: {
              select: { id: true, name: true, phone: true, status: true },
            },
            vehicle: {
              select: { id: true, registrationNumber: true, type: true, status: true },
            },
          },
        });

        // 4.4 Record Activity in same transaction
        await tx.activity.create({
          data: {
            type: 'DRIVER_ASSIGNED',
            description: `Driver ${driver.name} and Vehicle ${vehicle.registrationNumber} assigned to Shipment ${shipment.trackingNumber}`,
            actor: actor || 'Dispatcher',
            shipmentId: shipment.id,
            driverId: driver.id,
            vehicleId: vehicle.id,
            metadata: {
              shipmentId: shipment.id,
              trackingNumber: shipment.trackingNumber,
              driverId: driver.id,
              driverName: driver.name,
              vehicleId: vehicle.id,
              vehicleRegistration: vehicle.registrationNumber,
              assignedAt: new Date().toISOString(),
            },
          },
        });

        // 4.5 Record outbox event in same transaction
        const event = createShipmentLifecycleEvent({
          eventType: EVENT_TYPES.SHIPMENT_ASSIGNED,
          aggregateId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          previousStatus: shipment.status,
          currentStatus: updatedShipment.status,
          priority: updatedShipment.priority,
          origin: shipment.origin,
          destination: shipment.destination,
          driver: updatedShipment.driver,
          vehicle: updatedShipment.vehicle,
          actor: actor || 'Dispatcher',
          metadata: {
            driverId: driver.id,
            vehicleId: vehicle.id,
          },
        });

        await tx.outboxEvent.create({
          data: {
            eventId: event.eventId,
            eventType: event.eventType,
            aggregateType: 'SHIPMENT',
            aggregateId: shipment.id,
            payload: event,
            status: 'PENDING',
          },
        });

        return updatedShipment;
      },
      {
        isolationLevel: 'ReadCommitted',
        maxWait: 5000,
        timeout: 10000,
      }
    );
  });

  // Post-commit outbox trigger & cache invalidation
  triggerOutboxRelay();
  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return result;
}
