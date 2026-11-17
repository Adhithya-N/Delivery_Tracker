import prisma from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';
import {
  generateTrackingNumber,
  validateShipmentStatusTransition,
} from '../utils/validation.js';
import {
  createShipmentLifecycleEvent,
  EVENT_TYPES,
} from '../events/contracts/shipmentEvents.js';
import { triggerOutboxRelay } from '../events/rabbitmq/outboxRelay.js';
import { invalidateDashboardSummary } from './cache.service.js';

/**
 * Service handling business logic and Prisma operations for Shipments.
 */

export async function listShipments({ page, limit, skip, status, priority, search }) {
  const where = {};

  if (status) {
    where.status = status;
  }

  if (priority) {
    where.priority = priority;
  }

  if (search) {
    where.OR = [
      { trackingNumber: { contains: search, mode: 'insensitive' } },
      { origin: { contains: search, mode: 'insensitive' } },
      { destination: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, items] = await prisma.$transaction([
    prisma.shipment.count({ where }),
    prisma.shipment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        driver: {
          select: { id: true, name: true, phone: true, status: true },
        },
        vehicle: {
          select: { id: true, registrationNumber: true, type: true, status: true },
        },
      },
    }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getShipmentById(id) {
  const shipment = await prisma.shipment.findFirst({
    where: {
      OR: [{ id }, { trackingNumber: id }],
    },
    include: {
      driver: true,
      vehicle: true,
      activities: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!shipment) {
    throw new NotFoundError(`Shipment with identifier '${id}' not found.`);
  }

  return shipment;
}

export async function createShipment(payload) {
  const trackingNumber = payload.trackingNumber || generateTrackingNumber();

  const result = await prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.create({
      data: {
        trackingNumber,
        origin: payload.origin,
        destination: payload.destination,
        priority: payload.priority || 'MEDIUM',
        weight: payload.weight || null,
        estimatedDelivery: payload.estimatedDelivery || null,
        status: 'CREATED',
        driverId: payload.driverId || null,
        vehicleId: payload.vehicleId || null,
      },
      include: {
        driver: { select: { id: true, name: true } },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
    });

    await tx.activity.create({
      data: {
        type: 'SHIPMENT_CREATED',
        description: `Shipment ${shipment.trackingNumber} created — ${shipment.origin} to ${shipment.destination}`,
        actor: payload.actor || 'Dispatcher',
        shipmentId: shipment.id,
        metadata: {
          origin: shipment.origin,
          destination: shipment.destination,
          priority: shipment.priority,
        },
      },
    });

    // Record outbox event in same transaction
    const event = createShipmentLifecycleEvent({
      eventType: EVENT_TYPES.SHIPMENT_CREATED,
      aggregateId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      previousStatus: null,
      currentStatus: shipment.status,
      priority: shipment.priority,
      origin: shipment.origin,
      destination: shipment.destination,
      driver: shipment.driver,
      vehicle: shipment.vehicle,
      actor: payload.actor || 'Dispatcher',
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

    return shipment;
  });

  // Post-commit outbox trigger & cache invalidation
  triggerOutboxRelay();
  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return result;
}

export async function updateShipmentStatus(id, { status, actor, description, notes }) {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.shipment.findFirst({
      where: {
        OR: [{ id }, { trackingNumber: id }],
      },
    });

    if (!current) {
      throw new NotFoundError(`Shipment with identifier '${id}' not found.`);
    }

    // Validate state machine lifecycle rules
    validateShipmentStatusTransition(current.status, status);

    const updateData = { status };

    // Delivery timestamp behavior:
    // When transitioning into DELIVERED, stamp actualDelivery with current time.
    // If no state transition occurs (idempotent), preserve existing timestamps.
    if (status === 'DELIVERED' && !current.actualDelivery) {
      updateData.actualDelivery = new Date();
    }

    // Lifecycle Resource Management:
    // 1. Genuine transition into DELIVERED:
    if (status === 'DELIVERED' && current.status !== 'DELIVERED') {
      if (current.driverId) {
        const driver = await tx.driver.findUnique({
          where: { id: current.driverId },
          select: { id: true, status: true },
        });

        if (driver) {
          const driverData = {
            completedDeliveries: { increment: 1 },
          };
          if (driver.status === 'ON_TRIP') {
            driverData.status = 'AVAILABLE';
          }
          await tx.driver.update({
            where: { id: current.driverId },
            data: driverData,
          });
        }
      }

      if (current.vehicleId) {
        const vehicle = await tx.vehicle.findUnique({
          where: { id: current.vehicleId },
          select: { id: true, status: true },
        });

        if (vehicle && vehicle.status === 'IN_TRANSIT') {
          await tx.vehicle.update({
            where: { id: current.vehicleId },
            data: { status: 'AVAILABLE' },
          });
        }
      }
    }

    // 2. Reversion from ASSIGNED to CREATED (unassign):
    if (current.status === 'ASSIGNED' && status === 'CREATED') {
      updateData.driverId = null;
      updateData.vehicleId = null;

      if (current.driverId) {
        const driver = await tx.driver.findUnique({
          where: { id: current.driverId },
          select: { id: true, status: true },
        });

        if (driver && driver.status === 'ON_TRIP') {
          await tx.driver.update({
            where: { id: current.driverId },
            data: { status: 'AVAILABLE' },
          });
        }
      }

      if (current.vehicleId) {
        const vehicle = await tx.vehicle.findUnique({
          where: { id: current.vehicleId },
          select: { id: true, status: true },
        });

        if (vehicle && vehicle.status === 'IN_TRANSIT') {
          await tx.vehicle.update({
            where: { id: current.vehicleId },
            data: { status: 'AVAILABLE' },
          });
        }
      }
    }

    const updated = await tx.shipment.update({
      where: { id: current.id },
      data: updateData,
      include: {
        driver: { select: { id: true, name: true } },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
    });

    // Record activity event in the same transaction
    const activityType = status === 'DELIVERED' ? 'DELIVERY_COMPLETED' : 'STATUS_CHANGE';
    const eventDescription =
      description ||
      (status === 'DELIVERED'
        ? `${updated.trackingNumber} delivered at ${updated.destination}`
        : `Shipment ${updated.trackingNumber} status changed from ${current.status} to ${status}${notes ? ` — ${notes}` : ''}`);

    await tx.activity.create({
      data: {
        type: activityType,
        description: eventDescription,
        actor: actor || 'Dispatcher',
        shipmentId: updated.id,
        metadata: {
          previousStatus: current.status,
          newStatus: status,
          notes: notes || null,
        },
      },
    });

    // Record outbox event in same transaction
    const event = createShipmentLifecycleEvent({
      eventType: status === 'DELIVERED' ? 'DELIVERY_COMPLETED' : EVENT_TYPES.SHIPMENT_STATUS_CHANGED,
      aggregateId: updated.id,
      trackingNumber: updated.trackingNumber,
      previousStatus: current.status,
      currentStatus: updated.status,
      priority: updated.priority,
      origin: updated.origin,
      destination: updated.destination,
      driver: updated.driver,
      vehicle: updated.vehicle,
      actor: actor || 'Dispatcher',
      notes: notes || null,
    });

    await tx.outboxEvent.create({
      data: {
        eventId: event.eventId,
        eventType: event.eventType,
        aggregateType: 'SHIPMENT',
        aggregateId: updated.id,
        payload: event,
        status: 'PENDING',
      },
    });

    return {
      ...updated,
      previousStatus: current.status,
      description: eventDescription,
    };
  });

  // Post-commit outbox trigger & cache invalidation
  triggerOutboxRelay();
  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return result;
}
