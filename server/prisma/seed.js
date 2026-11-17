import prisma from '../src/config/db.js';
import { hashPassword } from '../src/utils/password.js';
import { config } from '../src/config/env.js';

/**
 * Helper to calculate ISO timestamps relative to seed execution time.
 * @param {number} hoursOffset - Positive for future (ETA), negative for past.
 */
function relativeHours(hoursOffset) {
  return new Date(Date.now() + hoursOffset * 60 * 60 * 1000);
}

/**
 * Demo Drivers (8 records)
 * Spans South Indian transit hubs with realistic licenses and ratings.
 */
const DEMO_DRIVERS = [
  {
    code: 'DRV-001',
    id: 'seed_drv_001',
    name: 'Rajesh Kumar',
    phone: '+91 98765 43210',
    licenseNumber: 'TN-0420150012345',
    status: 'ON_TRIP', // Active on TRK-1001 (In Transit)
    rating: 4.8,
    completedDeliveries: 34,
    experience: '6 Years',
    baseCity: 'Coimbatore',
  },
  {
    code: 'DRV-002',
    id: 'seed_drv_002',
    name: 'Suresh Menon',
    phone: '+91 98765 43211',
    licenseNumber: 'KL-0520160023456',
    status: 'ON_TRIP', // Active on TRK-1006 (Assigned)
    rating: 4.6,
    completedDeliveries: 28,
    experience: '4 Years',
    baseCity: 'Kochi',
  },
  {
    code: 'DRV-003',
    id: 'seed_drv_003',
    name: 'Arun Prasad',
    phone: '+91 98765 43212',
    licenseNumber: 'KA-0120170034567',
    status: 'ON_TRIP', // Active on TRK-1004 (In Transit)
    rating: 4.9,
    completedDeliveries: 52,
    experience: '8 Years',
    baseCity: 'Bengaluru',
  },
  {
    code: 'DRV-004',
    id: 'seed_drv_004',
    name: 'Vikram Singh',
    phone: '+91 98765 43213',
    licenseNumber: 'DL-0120180045678',
    status: 'ON_TRIP', // Active on TRK-1011 (Assigned)
    rating: 4.7,
    completedDeliveries: 41,
    experience: '5 Years',
    baseCity: 'Mysuru',
  },
  {
    code: 'DRV-005',
    id: 'seed_drv_005',
    name: 'Karthik Raja',
    phone: '+91 98765 43214',
    licenseNumber: 'TN-0920190056789',
    status: 'AVAILABLE', // Ready for dispatch
    rating: 4.5,
    completedDeliveries: 19,
    experience: '3 Years',
    baseCity: 'Salem',
  },
  {
    code: 'DRV-006',
    id: 'seed_drv_006',
    name: 'Anand Kulkarni',
    phone: '+91 98765 43215',
    licenseNumber: 'KA-0320200067890',
    status: 'ON_TRIP', // Active on TRK-1003 (Delayed)
    rating: 4.4,
    completedDeliveries: 23,
    experience: '4 Years',
    baseCity: 'Chennai',
  },
  {
    code: 'DRV-007',
    id: 'seed_drv_007',
    name: 'Deepa Selvam',
    phone: '+91 98765 43216',
    licenseNumber: 'PY-0120210078901',
    status: 'AVAILABLE', // Ready for dispatch
    rating: 4.9,
    completedDeliveries: 38,
    experience: '7 Years',
    baseCity: 'Puducherry',
  },
  {
    code: 'DRV-008',
    id: 'seed_drv_008',
    name: 'Mohammed Riaz',
    phone: '+91 98765 43217',
    licenseNumber: 'KA-0520220089012',
    status: 'OFF_DUTY', // Rest period after deliveries
    rating: 4.6,
    completedDeliveries: 30,
    experience: '5 Years',
    baseCity: 'Trivandrum',
  },
];

/**
 * Demo Vehicles (8 records)
 * Realistic Indian registration plates and commercial fleet categories.
 */
const DEMO_VEHICLES = [
  {
    code: 'VEH-001',
    id: 'seed_veh_001',
    registrationNumber: 'TN 04 AB 1234',
    type: 'Semi-Truck',
    capacity: '10 Ton',
    status: 'IN_TRANSIT', // Assigned to TRK-1001
    fuelLevel: 72,
    currentLocation: 'Coimbatore Highway',
    notes: 'Regular long-haul route operating normally.',
  },
  {
    code: 'VEH-002',
    id: 'seed_veh_002',
    registrationNumber: 'KL 05 CD 5678',
    type: 'Mini Truck',
    capacity: '4 Ton',
    status: 'IN_TRANSIT', // Assigned to TRK-1006
    fuelLevel: 90,
    currentLocation: 'Kochi Depot',
    notes: 'Pre-flight check completed, departing for Chennai.',
  },
  {
    code: 'VEH-003',
    id: 'seed_veh_003',
    registrationNumber: 'KA 01 EF 2345',
    type: 'Heavy Truck',
    capacity: '12 Ton',
    status: 'IN_TRANSIT', // Assigned to TRK-1004
    fuelLevel: 65,
    currentLocation: 'Bengaluru Outer Ring',
    notes: 'High-capacity inter-state cargo haul.',
  },
  {
    code: 'VEH-004',
    id: 'seed_veh_004',
    registrationNumber: 'MH 12 GH 6789',
    type: 'Trailer',
    capacity: '16 Ton',
    status: 'IN_TRANSIT', // Assigned to TRK-1011
    fuelLevel: 80,
    currentLocation: 'Mysuru Industrial Hub',
    notes: 'Heavy machinery transport assigned.',
  },
  {
    code: 'VEH-005',
    id: 'seed_veh_005',
    registrationNumber: 'TN 09 IJ 3456',
    type: 'Box Truck',
    capacity: '6 Ton',
    status: 'MAINTENANCE', // In depot maintenance
    fuelLevel: 45,
    currentLocation: 'Salem Service Yard',
    lastServiceDate: relativeHours(-48),
    notes: 'Undergoing routine brake inspection.',
  },
  {
    code: 'VEH-006',
    id: 'seed_veh_006',
    registrationNumber: 'AP 03 KL 7890',
    type: 'Flatbed',
    capacity: '8 Ton',
    status: 'IN_TRANSIT', // Assigned to TRK-1003 (Delayed)
    fuelLevel: 48,
    currentLocation: 'Salem Bypass',
    notes: 'Weather delay reported near Salem.',
  },
  {
    code: 'VEH-007',
    id: 'seed_veh_007',
    registrationNumber: 'PY 01 MN 4567',
    type: 'Cargo Van',
    capacity: '2.5 Ton',
    status: 'AVAILABLE', // Ready for immediate dispatch
    fuelLevel: 94,
    currentLocation: 'Chennai Depot',
    notes: 'Refueled and inspected, ready for dispatch.',
  },
  {
    code: 'VEH-008',
    id: 'seed_veh_008',
    registrationNumber: 'KA 05 OP 8901',
    type: 'Refrigerated Truck',
    capacity: '7 Ton',
    status: 'OFF_DUTY',
    fuelLevel: 55,
    currentLocation: 'Trivandrum Terminal',
    notes: 'Completed cold-chain run, parked for cleaning.',
  },
];

/**
 * Demo Shipments (15 records)
 * Balanced distribution across all 5 statuses and 3 priority levels.
 * Guarantees zero duplicate driver/vehicle assignments across active shipments.
 */
const DEMO_SHIPMENTS = [
  {
    id: 'seed_shp_1001',
    trackingNumber: 'TRK-1001',
    origin: 'Coimbatore',
    destination: 'Chennai',
    status: 'IN_TRANSIT',
    priority: 'HIGH',
    weight: '4.2 Ton',
    estimatedDelivery: relativeHours(3),
    actualDelivery: null,
    driverCode: 'DRV-001',
    vehicleCode: 'VEH-001',
  },
  {
    id: 'seed_shp_1002',
    trackingNumber: 'TRK-1002',
    origin: 'Bengaluru',
    destination: 'Kochi',
    status: 'DELIVERED',
    priority: 'MEDIUM',
    weight: '7.8 Ton',
    estimatedDelivery: relativeHours(-6),
    actualDelivery: relativeHours(-6),
    driverCode: 'DRV-008',
    vehicleCode: 'VEH-008',
  },
  {
    id: 'seed_shp_1003',
    trackingNumber: 'TRK-1003',
    origin: 'Chennai',
    destination: 'Madurai',
    status: 'DELAYED',
    priority: 'HIGH',
    weight: '3.5 Ton',
    estimatedDelivery: relativeHours(-1),
    actualDelivery: null,
    driverCode: 'DRV-006',
    vehicleCode: 'VEH-006',
  },
  {
    id: 'seed_shp_1004',
    trackingNumber: 'TRK-1004',
    origin: 'Kochi',
    destination: 'Bengaluru',
    status: 'IN_TRANSIT',
    priority: 'MEDIUM',
    weight: '9.1 Ton',
    estimatedDelivery: relativeHours(5),
    actualDelivery: null,
    driverCode: 'DRV-003',
    vehicleCode: 'VEH-003',
  },
  {
    id: 'seed_shp_1005',
    trackingNumber: 'TRK-1005',
    origin: 'Coimbatore',
    destination: 'Bengaluru',
    status: 'CREATED',
    priority: 'LOW',
    weight: '2.3 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1006',
    trackingNumber: 'TRK-1006',
    origin: 'Madurai',
    destination: 'Chennai',
    status: 'ASSIGNED',
    priority: 'MEDIUM',
    weight: '5.0 Ton',
    estimatedDelivery: relativeHours(8),
    actualDelivery: null,
    driverCode: 'DRV-002',
    vehicleCode: 'VEH-002',
  },
  {
    id: 'seed_shp_1007',
    trackingNumber: 'TRK-1007',
    origin: 'Trichy',
    destination: 'Coimbatore',
    status: 'CREATED',
    priority: 'LOW',
    weight: '6.4 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1008',
    trackingNumber: 'TRK-1008',
    origin: 'Bengaluru',
    destination: 'Hyderabad',
    status: 'DELIVERED',
    priority: 'LOW',
    weight: '8.0 Ton',
    estimatedDelivery: relativeHours(-24),
    actualDelivery: relativeHours(-24),
    driverCode: 'DRV-003',
    vehicleCode: 'VEH-003',
  },
  {
    id: 'seed_shp_1009',
    trackingNumber: 'TRK-1009',
    origin: 'Chennai',
    destination: 'Coimbatore',
    status: 'CREATED',
    priority: 'HIGH',
    weight: '3.2 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1010',
    trackingNumber: 'TRK-1010',
    origin: 'Kochi',
    destination: 'Trivandrum',
    status: 'DELIVERED',
    priority: 'MEDIUM',
    weight: '1.8 Ton',
    estimatedDelivery: relativeHours(-30),
    actualDelivery: relativeHours(-30),
    driverCode: 'DRV-008',
    vehicleCode: 'VEH-008',
  },
  {
    id: 'seed_shp_1011',
    trackingNumber: 'TRK-1011',
    origin: 'Mysuru',
    destination: 'Bengaluru',
    status: 'ASSIGNED',
    priority: 'HIGH',
    weight: '12.5 Ton',
    estimatedDelivery: relativeHours(6),
    actualDelivery: null,
    driverCode: 'DRV-004',
    vehicleCode: 'VEH-004',
  },
  {
    id: 'seed_shp_1012',
    trackingNumber: 'TRK-1012',
    origin: 'Hyderabad',
    destination: 'Chennai',
    status: 'CREATED',
    priority: 'HIGH',
    weight: '7.0 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1013',
    trackingNumber: 'TRK-1013',
    origin: 'Coimbatore',
    destination: 'Kochi',
    status: 'CREATED',
    priority: 'LOW',
    weight: '4.5 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1014',
    trackingNumber: 'TRK-1014',
    origin: 'Bengaluru',
    destination: 'Mangaluru',
    status: 'CREATED',
    priority: 'MEDIUM',
    weight: '5.6 Ton',
    estimatedDelivery: null,
    actualDelivery: null,
    driverCode: null,
    vehicleCode: null,
  },
  {
    id: 'seed_shp_1015',
    trackingNumber: 'TRK-1015',
    origin: 'Salem',
    destination: 'Chennai',
    status: 'DELIVERED',
    priority: 'LOW',
    weight: '1.2 Ton',
    estimatedDelivery: relativeHours(-36),
    actualDelivery: relativeHours(-36),
    driverCode: 'DRV-007',
    vehicleCode: 'VEH-007',
  },
];

/**
 * Demo Activities (16 records)
 * Chronological audit trails showcasing all ActivityType enums.
 */
const DEMO_ACTIVITIES = [
  {
    id: 'seed_act_001',
    type: 'SHIPMENT_CREATED',
    description: 'Shipment TRK-1013 created — Coimbatore to Kochi',
    actor: 'Dispatcher Ramesh',
    trackingNumber: 'TRK-1013',
    driverCode: null,
    vehicleCode: null,
    createdAt: relativeHours(-0.5),
  },
  {
    id: 'seed_act_002',
    type: 'STATUS_CHANGE',
    description: 'TRK-1003 marked as Delayed — heavy monsoon rain near Salem',
    actor: 'Driver Anand Kulkarni',
    trackingNumber: 'TRK-1003',
    driverCode: 'DRV-006',
    vehicleCode: 'VEH-006',
    createdAt: relativeHours(-1),
  },
  {
    id: 'seed_act_003',
    type: 'DRIVER_ASSIGNED',
    description: 'Driver Suresh Menon and Vehicle KL 05 CD 5678 assigned to TRK-1006',
    actor: 'Dispatcher Ananya',
    trackingNumber: 'TRK-1006',
    driverCode: 'DRV-002',
    vehicleCode: 'VEH-002',
    createdAt: relativeHours(-1.5),
  },
  {
    id: 'seed_act_004',
    type: 'SHIPMENT_CREATED',
    description: 'Shipment TRK-1005 created — Coimbatore to Bengaluru',
    actor: 'Dispatcher Ramesh',
    trackingNumber: 'TRK-1005',
    driverCode: null,
    vehicleCode: null,
    createdAt: relativeHours(-2),
  },
  {
    id: 'seed_act_005',
    type: 'DELIVERY_COMPLETED',
    description: 'TRK-1002 delivered at Kochi central warehouse',
    actor: 'Driver Mohammed Riaz',
    trackingNumber: 'TRK-1002',
    driverCode: 'DRV-008',
    vehicleCode: 'VEH-008',
    createdAt: relativeHours(-6),
  },
  {
    id: 'seed_act_006',
    type: 'VEHICLE_ALERT',
    description: 'Vehicle TN 09 IJ 3456 flagged for routine brake maintenance',
    actor: 'Maintenance Depot',
    trackingNumber: null,
    driverCode: null,
    vehicleCode: 'VEH-005',
    createdAt: relativeHours(-8),
  },
  {
    id: 'seed_act_007',
    type: 'DRIVER_ASSIGNED',
    description: 'Driver Vikram Singh and Vehicle MH 12 GH 6789 assigned to TRK-1011',
    actor: 'Dispatcher Ananya',
    trackingNumber: 'TRK-1011',
    driverCode: 'DRV-004',
    vehicleCode: 'VEH-004',
    createdAt: relativeHours(-10),
  },
  {
    id: 'seed_act_008',
    type: 'DELIVERY_COMPLETED',
    description: 'TRK-1010 delivered at Trivandrum logistics hub',
    actor: 'Driver Mohammed Riaz',
    trackingNumber: 'TRK-1010',
    driverCode: 'DRV-008',
    vehicleCode: 'VEH-008',
    createdAt: relativeHours(-30),
  },
  {
    id: 'seed_act_009',
    type: 'SHIPMENT_CREATED',
    description: 'Shipment TRK-1006 created — Madurai to Chennai',
    actor: 'Dispatcher Ramesh',
    trackingNumber: 'TRK-1006',
    driverCode: null,
    vehicleCode: null,
    createdAt: relativeHours(-12),
  },
  {
    id: 'seed_act_010',
    type: 'STATUS_CHANGE',
    description: 'TRK-1001 status changed to In Transit — departed Coimbatore Hub',
    actor: 'Driver Rajesh Kumar',
    trackingNumber: 'TRK-1001',
    driverCode: 'DRV-001',
    vehicleCode: 'VEH-001',
    createdAt: relativeHours(-14),
  },
  {
    id: 'seed_act_011',
    type: 'DRIVER_ASSIGNED',
    description: 'Driver Rajesh Kumar and Vehicle TN 04 AB 1234 assigned to TRK-1001',
    actor: 'Dispatcher Ananya',
    trackingNumber: 'TRK-1001',
    driverCode: 'DRV-001',
    vehicleCode: 'VEH-001',
    createdAt: relativeHours(-16),
  },
  {
    id: 'seed_act_012',
    type: 'VEHICLE_ALERT',
    description: 'Vehicle AP 03 KL 7890 reported low fuel (48%) en route',
    actor: 'Automated Telematics',
    trackingNumber: null,
    driverCode: null,
    vehicleCode: 'VEH-006',
    createdAt: relativeHours(-3),
  },
  {
    id: 'seed_act_013',
    type: 'DELIVERY_COMPLETED',
    description: 'TRK-1008 delivered at Hyderabad freight depot',
    actor: 'Driver Arun Prasad',
    trackingNumber: 'TRK-1008',
    driverCode: 'DRV-003',
    vehicleCode: 'VEH-003',
    createdAt: relativeHours(-24),
  },
  {
    id: 'seed_act_014',
    type: 'DELIVERY_COMPLETED',
    description: 'TRK-1015 delivered at Chennai central depot',
    actor: 'Driver Deepa Selvam',
    trackingNumber: 'TRK-1015',
    driverCode: 'DRV-007',
    vehicleCode: 'VEH-007',
    createdAt: relativeHours(-36),
  },
  {
    id: 'seed_act_015',
    type: 'STATUS_CHANGE',
    description: 'TRK-1004 status changed to In Transit — crossed Palakkad Gap',
    actor: 'Driver Arun Prasad',
    trackingNumber: 'TRK-1004',
    driverCode: 'DRV-003',
    vehicleCode: 'VEH-003',
    createdAt: relativeHours(-4),
  },
  {
    id: 'seed_act_016',
    type: 'SYSTEM_NOTICE',
    description: 'TrackFlow daily route optimization & fleet reconciliation completed',
    actor: 'TrackFlow System',
    trackingNumber: null,
    driverCode: null,
    vehicleCode: null,
    createdAt: relativeHours(-20),
  },
];

async function seed() {
  console.log('🚀 Starting TrackFlow safe idempotent database seeding...\n');

  const driverMap = {};
  const vehicleMap = {};
  const shipmentMap = {};

  // 1. Seed / Upsert Drivers
  console.log(`📦 Upserting ${DEMO_DRIVERS.length} Demo Drivers...`);
  for (const drv of DEMO_DRIVERS) {
    // Check by unique licenseNumber first to avoid duplicate conflicts if IDs differ
    const existing = await prisma.driver.findUnique({
      where: { licenseNumber: drv.licenseNumber },
    });

    const driverPayload = {
      name: drv.name,
      phone: drv.phone,
      licenseNumber: drv.licenseNumber,
      status: drv.status,
      rating: drv.rating,
      completedDeliveries: drv.completedDeliveries,
      experience: drv.experience,
      baseCity: drv.baseCity,
    };

    let resolvedId;
    if (existing) {
      const updated = await prisma.driver.update({
        where: { id: existing.id },
        data: driverPayload,
      });
      resolvedId = updated.id;
    } else {
      const created = await prisma.driver.create({
        data: {
          id: drv.id,
          ...driverPayload,
        },
      });
      resolvedId = created.id;
    }

    driverMap[drv.code] = resolvedId;
  }
  console.log(`   ✔ Successfully reconciled ${Object.keys(driverMap).length} drivers.`);

  // 2. Seed / Upsert Vehicles
  console.log(`\n🚛 Upserting ${DEMO_VEHICLES.length} Demo Vehicles...`);
  for (const veh of DEMO_VEHICLES) {
    const existing = await prisma.vehicle.findUnique({
      where: { registrationNumber: veh.registrationNumber },
    });

    const vehiclePayload = {
      registrationNumber: veh.registrationNumber,
      type: veh.type,
      capacity: veh.capacity,
      status: veh.status,
      fuelLevel: veh.fuelLevel,
      currentLocation: veh.currentLocation,
      lastServiceDate: veh.lastServiceDate || null,
      notes: veh.notes,
    };

    let resolvedId;
    if (existing) {
      const updated = await prisma.vehicle.update({
        where: { id: existing.id },
        data: vehiclePayload,
      });
      resolvedId = updated.id;
    } else {
      const created = await prisma.vehicle.create({
        data: {
          id: veh.id,
          ...vehiclePayload,
        },
      });
      resolvedId = created.id;
    }

    vehicleMap[veh.code] = resolvedId;
  }
  console.log(`   ✔ Successfully reconciled ${Object.keys(vehicleMap).length} vehicles.`);

  // 3. Seed / Upsert Shipments
  console.log(`\n📦 Upserting ${DEMO_SHIPMENTS.length} Demo Shipments...`);
  for (const shp of DEMO_SHIPMENTS) {
    const existing = await prisma.shipment.findUnique({
      where: { trackingNumber: shp.trackingNumber },
    });

    const shipmentPayload = {
      trackingNumber: shp.trackingNumber,
      origin: shp.origin,
      destination: shp.destination,
      status: shp.status,
      priority: shp.priority,
      weight: shp.weight,
      estimatedDelivery: shp.estimatedDelivery,
      actualDelivery: shp.actualDelivery,
      driverId: shp.driverCode ? driverMap[shp.driverCode] : null,
      vehicleId: shp.vehicleCode ? vehicleMap[shp.vehicleCode] : null,
    };

    let resolvedId;
    if (existing) {
      const updated = await prisma.shipment.update({
        where: { id: existing.id },
        data: shipmentPayload,
      });
      resolvedId = updated.id;
    } else {
      const created = await prisma.shipment.create({
        data: {
          id: shp.id,
          ...shipmentPayload,
        },
      });
      resolvedId = created.id;
    }

    shipmentMap[shp.trackingNumber] = resolvedId;
  }
  console.log(`   ✔ Successfully reconciled ${Object.keys(shipmentMap).length} shipments.`);

  // 4. Seed / Upsert Activities
  console.log(`\n📜 Upserting ${DEMO_ACTIVITIES.length} Demo Activities...`);
  let activityCount = 0;
  for (const act of DEMO_ACTIVITIES) {
    const activityPayload = {
      type: act.type,
      description: act.description,
      actor: act.actor,
      createdAt: act.createdAt,
      shipmentId: act.trackingNumber ? shipmentMap[act.trackingNumber] || null : null,
      driverId: act.driverCode ? driverMap[act.driverCode] || null : null,
      vehicleId: act.vehicleCode ? vehicleMap[act.vehicleCode] || null : null,
      metadata: {
        seeded: true,
        demoEventId: act.id,
        trackingNumber: act.trackingNumber || null,
      },
    };

    await prisma.activity.upsert({
      where: { id: act.id },
      update: activityPayload,
      create: {
        id: act.id,
        ...activityPayload,
      },
    });

    activityCount++;
  }
  console.log(`   ✔ Successfully reconciled ${activityCount} activities.`);

  // 5. Seed / Upsert Default Demo Users (ADMIN and OPERATIONS)
  console.log(`\n👤 Reconciling Default Demo Users...`);
  const adminPassword = config.seedAdminPassword || process.env.SEED_ADMIN_PASSWORD;
  const opsPassword = config.seedOpsPassword || process.env.SEED_OPS_PASSWORD;

  if (!adminPassword || !opsPassword) {
    console.log(
      '   ⚠️ Skipping user seeding: SEED_ADMIN_PASSWORD and SEED_OPS_PASSWORD must be set in .env to seed demo accounts.'
    );
  } else {
    const demoUsers = [
      {
        email: 'admin@trackflow.local',
        name: 'System Administrator',
        role: 'ADMIN',
        plainPassword: adminPassword,
      },
      {
        email: 'ops@trackflow.local',
        name: 'Operations Dispatcher',
        role: 'OPERATIONS',
        plainPassword: opsPassword,
      },
    ];

    for (const u of demoUsers) {
      const existing = await prisma.user.findUnique({
        where: { email: u.email },
      });

      if (!existing) {
        const passwordHash = await hashPassword(u.plainPassword);
        await prisma.user.create({
          data: {
            email: u.email,
            name: u.name,
            role: u.role,
            passwordHash,
            isActive: true,
          },
        });
        console.log(`   ✔ Created default user: ${u.email} (${u.role})`);
      } else {
        // Idempotent: Do not overwrite an existing user's password or role on subsequent runs
        console.log(`   ℹ Existing user preserved: ${u.email} (${existing.role})`);
      }
    }
  }

  console.log('\n✨ Database seeding completed safely and successfully with zero data loss!');
}

seed()
  .catch((e) => {
    console.error('❌ Seeding failed with error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
