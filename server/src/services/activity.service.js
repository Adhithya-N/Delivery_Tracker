import prisma from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';

/**
 * Service handling business logic and Prisma operations for Activity history.
 */

export async function listActivities({
  page,
  limit,
  skip,
  type,
  shipmentId,
  driverId,
  vehicleId,
  search,
  order = 'desc',
}) {
  const where = {};

  if (type) {
    where.type = type;
  }

  if (shipmentId) {
    where.shipmentId = shipmentId;
  }

  if (driverId) {
    where.driverId = driverId;
  }

  if (vehicleId) {
    where.vehicleId = vehicleId;
  }

  if (search) {
    where.OR = [
      { description: { contains: search, mode: 'insensitive' } },
      { actor: { contains: search, mode: 'insensitive' } },
      { shipment: { trackingNumber: { contains: search, mode: 'insensitive' } } },
      { driver: { name: { contains: search, mode: 'insensitive' } } },
      { vehicle: { registrationNumber: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const [total, items] = await prisma.$transaction([
    prisma.activity.count({ where }),
    prisma.activity.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: order },
      include: {
        shipment: {
          select: {
            id: true,
            trackingNumber: true,
            origin: true,
            destination: true,
            status: true,
            priority: true,
          },
        },
        driver: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            registrationNumber: true,
            type: true,
            status: true,
          },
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

export async function getActivityById(id) {
  const activity = await prisma.activity.findUnique({
    where: { id },
    include: {
      shipment: {
        select: {
          id: true,
          trackingNumber: true,
          origin: true,
          destination: true,
          status: true,
          priority: true,
        },
      },
      driver: {
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
        },
      },
      vehicle: {
        select: {
          id: true,
          registrationNumber: true,
          type: true,
          status: true,
        },
      },
    },
  });

  if (!activity) {
    throw new NotFoundError(`Activity record with ID '${id}' not found.`);
  }

  return activity;
}
