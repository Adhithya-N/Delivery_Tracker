import prisma from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';
import { invalidateDashboardSummary } from './cache.service.js';

/**
 * Service handling business logic and Prisma operations for Drivers.
 */

export async function listDrivers({ page, limit, skip, status, search }) {
  const where = {};

  if (status) {
    where.status = status;
  }

  if (search) {
    where.name = { contains: search, mode: 'insensitive' };
  }

  const [total, items] = await prisma.$transaction([
    prisma.driver.count({ where }),
    prisma.driver.findMany({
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

export async function getDriverById(id) {
  const driver = await prisma.driver.findUnique({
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

  if (!driver) {
    throw new NotFoundError(`Driver with ID '${id}' not found.`);
  }

  return driver;
}

export async function createDriver(payload) {
  const driver = await prisma.driver.create({
    data: {
      name: payload.name,
      phone: payload.phone || null,
      licenseNumber: payload.licenseNumber || null,
      status: payload.status || 'AVAILABLE',
      rating: payload.rating !== undefined ? payload.rating : null,
      completedDeliveries: payload.completedDeliveries || 0,
      experience: payload.experience || null,
      baseCity: payload.baseCity || null,
    },
  });

  await invalidateDashboardSummary().catch((err) => {
    console.warn('[Cache Invalidation Notice] Failed to invalidate dashboard summary:', err.message);
  });

  return driver;
}

export async function updateDriverStatus(id, { status, actor, description }) {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.driver.findUnique({ where: { id } });

    if (!current) {
      throw new NotFoundError(`Driver with ID '${id}' not found.`);
    }

    const updated = await tx.driver.update({
      where: { id },
      data: { status },
    });

    const eventDescription =
      description || `Driver ${updated.name} status updated from ${current.status} to ${status}`;

    await tx.activity.create({
      data: {
        type: 'STATUS_CHANGE',
        description: eventDescription,
        actor: actor || 'Fleet Manager',
        driverId: updated.id,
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
