import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Radio,
  AlertTriangle,
  RefreshCw,
  X,
  Navigation,
  Eye,
  Truck,
  Clock,
  MapPin,
} from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { getShipments } from '../../services/shipmentApi';
import { adaptShipment, formatBackendShipmentStatus } from '../../services/apiAdapters';
import { timeAgo } from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';

/**
 * South Indian logistics hub GPS coordinates matching the backend simulator.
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
  mangaluru: { lat: 12.9141, lng: 74.8560 },
};

/**
 * Simulated city positions on the 600x440 SVG canvas.
 */
const cityPositions = {
  'Coimbatore': { x: 220, y: 250 },
  'Chennai': { x: 420, y: 150 },
  'Bengaluru': { x: 240, y: 150 },
  'Kochi': { x: 160, y: 330 },
  'Madurai': { x: 280, y: 330 },
  'Trichy': { x: 320, y: 240 },
  'Hyderabad': { x: 320, y: 40 },
  'Mysuru': { x: 200, y: 200 },
  'Salem': { x: 300, y: 200 },
  'Trivandrum': { x: 150, y: 390 },
  'Mangaluru': { x: 120, y: 170 },
};

const statusColors = {
  'In Transit': '#2563eb',
  'Delayed': '#ef4444',
  'Assigned': '#f59e0b',
  'Created': '#64748b',
  'Delivered': '#14b8a6',
};

/**
 * Calculates accurate SVG canvas coordinates (x, y) from real GPS coordinates.
 * Projects along the corridor vector or applies geographic linear projection.
 */
function calculateMarkerPosition(location, shipment) {
  if (!location || typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
    return null;
  }

  const from = cityPositions[shipment.origin];
  const to = cityPositions[shipment.destination];
  const originCoord = CITY_COORDINATES[shipment.origin?.toLowerCase()];
  const destCoord = CITY_COORDINATES[shipment.destination?.toLowerCase()];

  if (from && to && originCoord && destCoord) {
    const latDiff = destCoord.lat - originCoord.lat;
    const lngDiff = destCoord.lng - originCoord.lng;
    let progress = 0.5;

    if (Math.abs(latDiff) > 0.001) {
      progress = (location.latitude - originCoord.lat) / latDiff;
    } else if (Math.abs(lngDiff) > 0.001) {
      progress = (location.longitude - originCoord.lng) / lngDiff;
    }

    // Clamp progress safely to [0, 1]
    progress = Math.max(0, Math.min(1, progress));
    return {
      x: Math.round(from.x + (to.x - from.x) * progress),
      y: Math.round(from.y + (to.y - from.y) * progress),
    };
  }

  // Geographic projection fallback for non-hub coordinates
  const minLat = 8.2;
  const maxLat = 17.5;
  const minLng = 74.8;
  const maxLng = 80.5;
  const x = 110 + ((location.longitude - minLng) / (maxLng - minLng)) * 320;
  const y = 400 - ((location.latitude - minLat) / (maxLat - minLat)) * 360;

  return {
    x: Math.round(Math.max(20, Math.min(580, x))),
    y: Math.round(Math.max(20, Math.min(420, y))),
  };
}

/**
 * Live Operations Map Panel.
 * Connected to live PostgreSQL shipments and real-time Socket.IO GPS telemetry.
 */
export default function LiveMapPanel({ onSelectShipment }) {
  const { socket, isConnected, connectionStatus } = useSocket();

  const [shipments, setShipments] = useState([]);
  const [locations, setLocations] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedShipment, setSelectedShipment] = useState(null);

  // Set of canonical shipment IDs currently joined on Socket.IO
  const subscribedShipmentIdsRef = useRef(new Set());

  // 1. Fetch initial live shipment records from PostgreSQL backend
  const fetchActiveShipments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getShipments({ limit: 50 });
      if (res?.data) {
        const adapted = res.data.map(adaptShipment);
        setShipments(adapted);
      } else {
        setShipments([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load active shipments for map.');
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActiveShipments();
  }, [fetchActiveShipments]);

  // 2. Manage Socket.IO shipment room subscriptions and telemetry event listeners
  useEffect(() => {
    if (!socket || !isConnected) {
      return;
    }

    // Subscribe to tracking rooms for shipments eligible for simulated GPS
    const eligibleForTelemetry = shipments.filter(s =>
      ['IN_TRANSIT', 'DELAYED', 'ASSIGNED'].includes(s.rawStatus)
    );

    eligibleForTelemetry.forEach(s => {
      const canonicalId = s.backendId || s.id;
      if (canonicalId && !subscribedShipmentIdsRef.current.has(canonicalId)) {
        subscribedShipmentIdsRef.current.add(canonicalId);
        socket.emit('shipment:join', { shipmentId: canonicalId });
      }
    });

    // Handle real-time GPS telemetry packets
    const handleLocation = (payload) => {
      if (!payload || !payload.shipmentId) return;
      if (typeof payload.latitude !== 'number' || typeof payload.longitude !== 'number') return;

      setLocations(prev => {
        const key = payload.shipmentId;
        const existing = prev[key];

        // Discard out-of-order stale telemetry events safely
        if (existing?.timestamp && payload.timestamp) {
          if (new Date(payload.timestamp).getTime() < new Date(existing.timestamp).getTime()) {
            return prev;
          }
        }

        return {
          ...prev,
          [key]: payload,
          ...(payload.trackingNumber && { [payload.trackingNumber]: payload }),
        };
      });
    };

    // Handle authoritative lifecycle status transitions
    const handleUpdate = (payload) => {
      if (!payload || !payload.shipmentId) return;

      setShipments(prevShipments =>
        prevShipments.map(s => {
          if (
            s.backendId === payload.shipmentId ||
            s.id === payload.shipmentId ||
            s.trackingNumber === payload.shipmentId
          ) {
            const formatted = formatBackendShipmentStatus(payload.status);
            return {
              ...s,
              status: formatted,
              rawStatus: payload.status,
              updatedAt: payload.timestamp || new Date().toISOString(),
              ...(payload.driver && { driver: payload.driver }),
              ...(payload.vehicle && { vehicle: payload.vehicle }),
            };
          }
          return s;
        })
      );

      // If shipment transitioned to IN_TRANSIT or DELAYED and not yet joined, subscribe immediately
      if (['IN_TRANSIT', 'DELAYED'].includes(payload.status)) {
        if (!subscribedShipmentIdsRef.current.has(payload.shipmentId)) {
          subscribedShipmentIdsRef.current.add(payload.shipmentId);
          socket.emit('shipment:join', { shipmentId: payload.shipmentId });
        }
      }
    };

    // Auto-rejoin all active rooms upon Socket.IO reconnection
    const handleReconnect = () => {
      if (socket.connected) {
        for (const shipmentId of subscribedShipmentIdsRef.current) {
          socket.emit('shipment:join', { shipmentId });
        }
      }
    };

    socket.on('shipment:location', handleLocation);
    socket.on('shipment:update', handleUpdate);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('shipment:location', handleLocation);
      socket.off('shipment:update', handleUpdate);
      socket.off('connect', handleReconnect);

      // Cleanly leave all subscribed rooms
      for (const shipmentId of subscribedShipmentIdsRef.current) {
        if (socket.connected) {
          socket.emit('shipment:leave', { shipmentId });
        }
      }
      subscribedShipmentIdsRef.current.clear();
    };
  }, [socket, isConnected, shipments]);

  // Filter shipments based on current status filter dropdown
  const filteredShipments = useMemo(() => {
    let list = shipments.filter(
      sh => cityPositions[sh.origin] && cityPositions[sh.destination]
    );

    if (statusFilter !== 'all') {
      list = list.filter(sh => sh.status === statusFilter);
    }
    return list;
  }, [shipments, statusFilter]);

  // Count active units transmitting coordinates
  const activeTransmittingCount = useMemo(() => {
    return Object.values(locations).filter(
      loc => loc?.timestamp && Date.now() - new Date(loc.timestamp).getTime() < 30000
    ).length;
  }, [locations]);

  function handleZoomIn() {
    setZoom(z => Math.min(z + 0.2, 2));
  }
  function handleZoomOut() {
    setZoom(z => Math.max(z - 0.2, 0.6));
  }
  function handleRecenter() {
    setZoom(1);
  }

  // Selected shipment telemetry record
  const selectedLocation = selectedShipment
    ? locations[selectedShipment.backendId] ||
      locations[selectedShipment.id] ||
      locations[selectedShipment.trackingNumber]
    : null;

  return (
    <div className="map-panel">
      {/* Map Header */}
      <div className="px-4 py-3 border-b border-navy-200 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-navy-900">Live Operations</h3>
              <div
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isConnected
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-navy-100 text-navy-700'
                }`}
              >
                <Radio
                  size={11}
                  className={isConnected ? 'text-emerald-600 animate-pulse' : 'text-navy-400'}
                />
                <span>
                  {isConnected
                    ? `${activeTransmittingCount} Transmitting Live`
                    : connectionStatus === 'connecting'
                    ? 'Connecting Feed...'
                    : 'Telemetry Offline'}
                </span>
              </div>
            </div>
            <p className="text-xs text-navy-500">
              South Indian Freight Corridors &middot; Real-time Socket.IO Telemetry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {loading && (
            <RefreshCw size={14} className="animate-spin text-accent" title="Loading shipments..." />
          )}
          <select
            id="map-status-filter"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="px-2 py-1.5 text-xs border border-navy-200 rounded-lg bg-white text-navy-700 focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <option value="all">All Statuses</option>
            <option value="In Transit">In Transit</option>
            <option value="Delayed">Delayed</option>
            <option value="Assigned">Assigned</option>
            <option value="Created">Created</option>
            <option value="Delivered">Delivered</option>
          </select>
          <button
            onClick={handleZoomIn}
            className="p-1.5 border border-navy-200 rounded-lg hover:bg-navy-50 transition"
            aria-label="Zoom in"
            id="map-zoom-in"
          >
            <ZoomIn size={16} className="text-navy-600" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-1.5 border border-navy-200 rounded-lg hover:bg-navy-50 transition"
            aria-label="Zoom out"
            id="map-zoom-out"
          >
            <ZoomOut size={16} className="text-navy-600" />
          </button>
          <button
            onClick={handleRecenter}
            className="p-1.5 border border-navy-200 rounded-lg hover:bg-navy-50 transition"
            aria-label="Recenter map"
            id="map-recenter"
          >
            <Maximize2 size={16} className="text-navy-600" />
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-3 bg-red-50 border-b border-red-200 text-xs text-status-danger flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="flex-shrink-0" />
            <span>Map Error: {error}</span>
          </div>
          <button
            onClick={fetchActiveShipments}
            className="px-2 py-0.5 bg-status-danger text-white rounded text-xs font-semibold hover:bg-status-danger/90"
          >
            Retry
          </button>
        </div>
      )}

      {/* SVG Map Canvas */}
      <div className="relative bg-navy-50 overflow-hidden" style={{ height: '390px' }}>
        <svg
          viewBox="0 0 600 440"
          className="w-full h-full"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.3s ease',
          }}
        >
          {/* Background grid pattern */}
          <defs>
            <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e2e8f0" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="600" height="440" fill="url(#grid)" />

          {/* South India outline (simplified geometry) */}
          <path
            d="M 80 20 L 480 20 L 500 60 L 470 120 L 450 180 L 420 250 L 350 350 L 280 400 L 200 420 L 140 380 L 100 300 L 90 220 L 80 140 Z"
            fill="#f1f5f9"
            stroke="#cbd5e1"
            strokeWidth="1.5"
          />

          {/* Route lines */}
          {filteredShipments.map(s => {
            const from = cityPositions[s.origin];
            const to = cityPositions[s.destination];
            if (!from || !to) return null;
            const color = statusColors[s.status] || '#64748b';
            const isSelected = selectedShipment?.id === s.id || selectedShipment?.backendId === s.backendId;

            return (
              <line
                key={`line-${s.id}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={color}
                strokeWidth={isSelected ? '3' : '2'}
                strokeDasharray={s.status === 'Delayed' ? '6,4' : 'none'}
                opacity={isSelected ? '0.9' : '0.45'}
                className="cursor-pointer transition hover:opacity-100"
                onClick={() => setSelectedShipment(s)}
              />
            );
          })}

          {/* City dots & labels */}
          {Object.entries(cityPositions).map(([city, pos]) => (
            <g key={city}>
              <circle cx={pos.x} cy={pos.y} r="4" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
              <text
                x={pos.x}
                y={pos.y - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#475569"
                fontWeight="500"
                fontFamily="Inter, sans-serif"
              >
                {city}
              </text>
            </g>
          ))}

          {/* Real-time Vehicle Markers (Positioned from authentic GPS telemetry) */}
          {filteredShipments
            .filter(s => s.status === 'In Transit' || s.status === 'Delayed')
            .map(s => {
              const location =
                locations[s.backendId] || locations[s.id] || locations[s.trackingNumber];

              // Only render animated markers for shipments with actual received coordinates
              const pos = calculateMarkerPosition(location, s);
              if (!pos) return null;

              const color = statusColors[s.status] || '#2563eb';
              const isSelected =
                selectedShipment?.id === s.id || selectedShipment?.backendId === s.backendId;

              return (
                <g
                  key={`marker-${s.id}`}
                  className="cursor-pointer transition"
                  onClick={() => setSelectedShipment(s)}
                >
                  {/* Pulsating radar ring */}
                  <circle cx={pos.x} cy={pos.y} r="8" fill={color} opacity="0.25">
                    <animate attributeName="r" values="8;16;8" dur="2s" repeatCount="indefinite" />
                  </circle>
                  {/* Active marker core */}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isSelected ? '6.5' : '5'}
                    fill={color}
                    stroke="#ffffff"
                    strokeWidth={isSelected ? '2.5' : '2'}
                  />
                  {/* Tracking identifier badge */}
                  <text
                    x={pos.x + 12}
                    y={pos.y + 4}
                    fontSize="9"
                    fill={isSelected ? '#0f172a' : color}
                    fontWeight={isSelected ? '700' : '600'}
                    fontFamily="Inter, sans-serif"
                  >
                    {s.trackingNumber || s.id}
                  </text>
                </g>
              );
            })}
        </svg>

        {/* Selected Shipment Detail Card Overlay */}
        {selectedShipment && (
          <div className="absolute top-3 right-3 w-72 bg-white/95 backdrop-blur border border-navy-200 rounded-xl p-3.5 shadow-lg text-xs animate-in fade-in z-20">
            <div className="flex items-center justify-between gap-2 border-b border-navy-100 pb-2 mb-2">
              <div className="flex items-center gap-1.5 font-bold text-navy-900 font-mono">
                <Truck size={14} className="text-accent" />
                <span>{selectedShipment.trackingNumber || selectedShipment.id}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <StatusBadge status={selectedShipment.status} />
                <button
                  onClick={() => setSelectedShipment(null)}
                  className="text-navy-400 hover:text-navy-800 p-0.5 rounded transition"
                  aria-label="Close detail card"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="space-y-2 text-navy-700">
              {/* Route */}
              <div className="flex items-center justify-between text-[11px] bg-navy-50 p-2 rounded-lg">
                <span className="font-semibold text-navy-900">{selectedShipment.origin}</span>
                <span className="text-navy-400">&rarr;</span>
                <span className="font-semibold text-navy-900">{selectedShipment.destination}</span>
              </div>

              {/* Driver & Vehicle */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-navy-400 block uppercase text-[9px] font-bold">Driver</span>
                  <span className="font-medium truncate block">
                    {selectedShipment.driver?.name || 'Unassigned'}
                  </span>
                </div>
                <div>
                  <span className="text-navy-400 block uppercase text-[9px] font-bold">Vehicle</span>
                  <span className="font-medium truncate block font-mono">
                    {selectedShipment.vehicle?.registrationNumber ||
                      selectedShipment.vehicle?.regNumber ||
                      'Unassigned'}
                  </span>
                </div>
              </div>

              {/* Real-time Telemetry State */}
              <div className="border-t border-navy-100 pt-2">
                {selectedLocation ? (
                  <div className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500 font-medium">Coordinates:</span>
                      <span className="font-mono font-semibold text-navy-800">
                        {selectedLocation.latitude?.toFixed(4)}° N, {selectedLocation.longitude?.toFixed(4)}° E
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500 font-medium">Speed & Heading:</span>
                      <span className="font-semibold text-navy-800">
                        {selectedLocation.speedKmh} km/h &middot; {selectedLocation.heading}°
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500 font-medium">Last Ping:</span>
                      <span className="text-navy-600">
                        {selectedLocation.timestamp ? timeAgo(selectedLocation.timestamp) : 'Just now'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[10px]">
                    Awaiting initial GPS telemetry ping from transit corridor...
                  </div>
                )}
              </div>

              {/* View Full Drawer Action */}
              {typeof onSelectShipment === 'function' && (
                <button
                  onClick={() => onSelectShipment(selectedShipment)}
                  className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-accent text-white rounded-lg text-xs font-semibold hover:bg-accent-dark transition shadow-xs"
                >
                  <Eye size={12} />
                  <span>Inspect Shipment Details</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur border border-navy-200 rounded-lg px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 z-10">
          {Object.entries(statusColors).map(([status, color]) => (
            <div key={status} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
              <span className="text-[10px] text-navy-600 font-medium">{status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
