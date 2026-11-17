import prisma from '../config/db.js';

/**
 * Service calculating live database aggregation metrics for the TrackFlow dashboard.
 */
export async function getDashboardSummary() {
  const [
    shipmentsTotal,
    shipmentsByStatusRaw,
    driversTotal,
    driversByStatusRaw,
    vehiclesTotal,
    vehiclesByStatusRaw,
    dispatchAwaiting,
    dispatchInTransitOrAssigned,
    dispatchActiveAssignments,
    activitiesTotal,
    recentEvents,
  ] = await Promise.all([
    // 1. Total shipments count
    prisma.shipment.count(),

    // 2. Shipments grouped by status
    prisma.shipment.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),

    // 3. Total drivers count
    prisma.driver.count(),

    // 4. Drivers grouped by status
    prisma.driver.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),

    // 5. Total vehicles count
    prisma.vehicle.count(),

    // 6. Vehicles grouped by status
    prisma.vehicle.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),

    // 7. Shipments awaiting dispatch (CREATED state without assigned resources)
    prisma.shipment.count({
      where: {
        status: 'CREATED',
        driverId: null,
        vehicleId: null,
      },
    }),

    // 8. Shipments currently assigned or in transit
    prisma.shipment.count({
      where: {
        status: { in: ['ASSIGNED', 'IN_TRANSIT'] },
      },
    }),

    // 9. Active assignment count (linked to active shipments)
    prisma.shipment.count({
      where: {
        status: { in: ['ASSIGNED', 'IN_TRANSIT', 'DELAYED'] },
        driverId: { not: null },
        vehicleId: { not: null },
      },
    }),

    // 10. Total activities count
    prisma.activity.count(),

    // 11. Most recent activity records with select entity metadata
    prisma.activity.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        shipment: {
          select: {
            id: true,
            trackingNumber: true,
            origin: true,
            destination: true,
            status: true,
          },
        },
        driver: {
          select: {
            id: true,
            name: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            registrationNumber: true,
            type: true,
          },
        },
      },
    }),
  ]);

  // Map shipments by status with zero defaults
  const shipmentsByStatus = {
    CREATED: 0,
    ASSIGNED: 0,
    IN_TRANSIT: 0,
    DELAYED: 0,
    DELIVERED: 0,
  };
  for (const group of shipmentsByStatusRaw) {
    shipmentsByStatus[group.status] = group._count._all;
  }

  // Map drivers by status with zero defaults
  const driversByStatus = {
    AVAILABLE: 0,
    ON_TRIP: 0,
    OFF_DUTY: 0,
  };
  for (const group of driversByStatusRaw) {
    driversByStatus[group.status] = group._count._all;
  }

  // Map vehicles by status with zero defaults
  const vehiclesByStatus = {
    AVAILABLE: 0,
    IN_TRANSIT: 0,
    MAINTENANCE: 0,
    OFF_DUTY: 0,
  };
  for (const group of vehiclesByStatusRaw) {
    vehiclesByStatus[group.status] = group._count._all;
  }

  return {
    shipments: {
      total: shipmentsTotal,
      byStatus: shipmentsByStatus,
      delayed: shipmentsByStatus.DELAYED,
      delivered: shipmentsByStatus.DELIVERED,
    },
    fleet: {
      drivers: {
        total: driversTotal,
        available: driversByStatus.AVAILABLE,
        onTrip: driversByStatus.ON_TRIP,
        offDuty: driversByStatus.OFF_DUTY,
      },
      vehicles: {
        total: vehiclesTotal,
        available: vehiclesByStatus.AVAILABLE,
        inTransit: vehiclesByStatus.IN_TRANSIT,
        maintenance: vehiclesByStatus.MAINTENANCE,
        offDuty: vehiclesByStatus.OFF_DUTY,
      },
    },
    dispatch: {
      inTransitOrAssigned: dispatchInTransitOrAssigned,
      awaitingDispatch: dispatchAwaiting,
      activeAssignments: dispatchActiveAssignments,
    },
    activity: {
      total: activitiesTotal,
      recentEvents,
    },
  };
}
