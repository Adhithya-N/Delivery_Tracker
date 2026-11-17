import prisma from '../config/db.js';
import { SOCKET_EVENTS, getShipmentRoom } from './events.js';

/**
 * South Indian logistics transit hub coordinates (latitude, longitude).
 * Used to deterministically generate simulated GPS waypoint progress.
 */
const CITY_COORDINATES = {
  coimbatore: { lat: 11.0168, lng: 76.9558 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  madurai: { lat: 9.9252, lng: 78.1198 },
  salem: { lat: 11.6643, lng: 78.1460 },
  trichy: { lat: 10.7905, lng: 78.7047 },
  hyderabad: { lat: 17.3850, lng: 78.4867 },
  mysuru: { lat: 12.2958, lng: 76.6394 },
  trivandrum: { lat: 8.5241, lng: 76.9366 },
};

const DEFAULT_COORDINATE = { lat: 11.5000, lng: 78.0000 };

/**
 * Calculate approximate compass bearing (degrees) between two points.
 */
function calculateHeading(startLat, startLng, destLat, destLng) {
  const y = destLng - startLng;
  const x = destLat - startLat;
  const rad = Math.atan2(y, x);
  let deg = (rad * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

/**
 * Lookup hub coordinate by city name with case-insensitive fallback.
 */
function getHubCoordinates(cityName) {
  if (!cityName || typeof cityName !== 'string') return DEFAULT_COORDINATE;
  const key = cityName.trim().toLowerCase();
  return CITY_COORDINATES[key] || DEFAULT_COORDINATE;
}

// In-memory simulation tracking (Zero database writes, bounded memory)
const simulationRegistry = new Map();
let simulatorTimer = null;

/**
 * Perform a single simulation step across currently active, eligible shipments.
 * Eligible statuses: IN_TRANSIT, DELAYED.
 *
 * @param {import('socket.io').Server} io - Initialized Socket.IO server instance
 */
async function runSimulationTick(io) {
  try {
    // 1. Guard check: skip tick if no client is connected to Socket.IO
    if (!io || io.engine?.clientsCount === 0) {
      return;
    }

    // 2. Discover active shipment rooms that currently have at least 1 socket subscriber
    const adapterRooms = io.sockets.adapter.rooms;
    const activeSubscribedShipmentIds = [];

    for (const [roomName, socketSet] of adapterRooms.entries()) {
      if (roomName.startsWith('shipment:') && socketSet && socketSet.size > 0) {
        const canonicalId = roomName.slice(9);
        if (canonicalId) {
          activeSubscribedShipmentIds.push(canonicalId);
        }
      }
    }

    // If no shipment rooms have active subscribers, skip database queries entirely
    if (activeSubscribedShipmentIds.length === 0) {
      return;
    }

    // 3. Fetch ONLY shipments that are currently subscribed AND in tracking-eligible statuses
    const eligibleShipments = await prisma.shipment.findMany({
      where: {
        id: { in: activeSubscribedShipmentIds },
        status: { in: ['IN_TRANSIT', 'DELAYED'] },
      },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        origin: true,
        destination: true,
      },
    });

    const activeEligibleIds = new Set(eligibleShipments.map((s) => s.id));

    // 4. Prune shipments from memory that are no longer eligible or subscribed
    for (const id of simulationRegistry.keys()) {
      if (!activeEligibleIds.has(id)) {
        simulationRegistry.delete(id);
      }
    }

    if (eligibleShipments.length === 0) {
      return;
    }

    // 5. Emit simulated telemetry exclusively to the active subscribers in each dedicated room
    for (const shipment of eligibleShipments) {
      const room = getShipmentRoom(shipment.id);

      // Verify room still has active socket subscribers before calculating coordinates
      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (!roomSockets || roomSockets.size === 0) {
        continue;
      }

      // Initialize or advance in-memory position state
      let simState = simulationRegistry.get(shipment.id);
      if (!simState) {
        // Deterministic start position based on tracking number hash
        const seedVal = shipment.trackingNumber
          ? shipment.trackingNumber.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 60
          : 20;
        simState = {
          progress: Math.min(Math.max(seedVal / 100, 0.1), 0.8),
          direction: 1,
        };
        simulationRegistry.set(shipment.id, simState);
      }

      const originCoord = getHubCoordinates(shipment.origin);
      const destCoord = getHubCoordinates(shipment.destination);

      // Advance progress along route corridor
      // In transit moves steadily; delayed moves slowly with minor jitter
      const speedKmh =
        shipment.status === 'DELAYED'
          ? Math.floor(8 + Math.random() * 8) // Delayed: 8-16 km/h
          : Math.floor(52 + Math.random() * 16); // In transit: 52-68 km/h

      const stepIncrement = shipment.status === 'DELAYED' ? 0.003 : 0.015;

      if (simState.direction === 1) {
        simState.progress += stepIncrement;
        if (simState.progress >= 0.95) {
          simState.progress = 0.95;
          simState.direction = -1;
        }
      } else {
        simState.progress -= stepIncrement;
        if (simState.progress <= 0.05) {
          simState.progress = 0.05;
          simState.direction = 1;
        }
      }

      // Linear interpolation between origin and destination coordinates
      const currentLat = originCoord.lat + (destCoord.lat - originCoord.lat) * simState.progress;
      const currentLng = originCoord.lng + (destCoord.lng - originCoord.lng) * simState.progress;

      const heading = calculateHeading(originCoord.lat, originCoord.lng, destCoord.lat, destCoord.lng);

      // Authoritative simulated telemetry payload
      const telemetryPayload = {
        shipmentId: shipment.id,
        trackingNumber: shipment.trackingNumber,
        status: shipment.status,
        latitude: parseFloat(currentLat.toFixed(5)),
        longitude: parseFloat(currentLng.toFixed(5)),
        speedKmh,
        heading: Math.round(heading),
        timestamp: new Date().toISOString(),
        source: 'SIMULATED',
        origin: shipment.origin,
        destination: shipment.destination,
      };

      // Broadcast exclusively to the specific shipment room
      io.to(room).emit(SOCKET_EVENTS.SHIPMENT_LOCATION, telemetryPayload);
    }
  } catch (err) {
    console.error('[GPS Simulator] Error during simulation tick:', err.message);
  }
}

/**
 * Start the singleton simulated GPS background loop.
 *
 * @param {import('socket.io').Server} io - Active Socket.IO server
 */
export function startGpsSimulator(io) {
  if (simulatorTimer) {
    return;
  }

  const isEnabled = process.env.GPS_SIMULATOR_ENABLED !== 'false';
  if (!isEnabled) {
    console.log('[GPS Simulator] Simulated GPS feed is disabled by configuration (GPS_SIMULATOR_ENABLED=false).');
    return;
  }

  const intervalMs = Math.max(
    parseInt(process.env.GPS_SIMULATOR_INTERVAL_MS, 10) || 5000,
    2000
  );

  console.log(`[GPS Simulator] Started simulated GPS feed (interval: ${intervalMs}ms, source: 'SIMULATED').`);

  // Run initial simulation step shortly after startup
  setTimeout(() => runSimulationTick(io), 1500);

  // Maintain single process-level timer loop
  simulatorTimer = setInterval(() => runSimulationTick(io), intervalMs);
}

/**
 * Gracefully stop the simulated GPS background loop and clear memory timers.
 */
export function stopGpsSimulator() {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
    simulationRegistry.clear();
    console.log('[GPS Simulator] Stopped simulated GPS loop.');
  }
}
