import prisma from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';
import { invalidateDashboardSummary } from './cache.service.js';

/**
 * Service handling business logic and Prisma operations for Vehicles.
 */

export async function listVehicles({ page, limit, skip, status, search }) {
  const where = {};

  if (status) {
    where.status = status;
  }

  if (search) {
    where.OR = [
      { registrationNumber: { contains: search, mode: 'insensitive' } },
      { type: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, items] = await prisma.$transaction([
    prisma.vehicle.count({ where }),
    prisma.vehicle.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { shipments: true },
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

export async function getVehicleById(id) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: {
      shipments: {
        take: 5,
        orderBy: { createdAt: 'desc' },
      },
      activities: {
        take: 10,
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!vehicle) {
    throw new NotFoundError(`Vehicle with ID '${id}' not found.`);
  }

  return vehicle;
}

export async function createVehicle(payload) {
  const vehicle = await prisma.vehicle.create({
    data: {
      registrationNumber: payload.registrationNumber,
      type: payload.type,
      status: payload.status || 'AVAILABLE',
      capacity: payload.capacity || null,
      fuelLevel: payload.fuelLevel !== undefined ? payload.fuelLevel : null,
      currentLocation: payload.currentLocation || null,
      lastServiceDate: payload.lastServiceDate || null,
      notes: payload.notes || null,
    },
  });

  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return vehicle;
}

export async function updateVehicleStatus(id, { status, actor, description }) {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.vehicle.findUnique({ where: { id } });

    if (!current) {
      throw new NotFoundError(`Vehicle with ID '${id}' not found.`);
    }

    const updated = await tx.vehicle.update({
      where: { id },
      data: { status },
    });

    // Alert if moving into maintenance, otherwise standard status change
    const activityType = status === 'MAINTENANCE' ? 'VEHICLE_ALERT' : 'STATUS_CHANGE';
    const eventDescription =
      description ||
      (status === 'MAINTENANCE'
        ? `Vehicle ${updated.registrationNumber} flagged for maintenance`
        : `Vehicle ${updated.registrationNumber} status changed from ${current.status} to ${status}`);

    await tx.activity.create({
      data: {
        type: activityType,
        description: eventDescription,
        actor: actor || 'Fleet Manager',
        vehicleId: updated.id,
        metadata: {
          previousStatus: current.status,
          newStatus: status,
        },
      },
    });

    return updated;
  });

  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return result;
}
