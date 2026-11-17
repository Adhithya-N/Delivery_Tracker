import { useState, useEffect } from 'react';
import {
  X,
  Truck,
  User,
  Package,
  Clock,
  ShieldCheck,
  ShieldAlert,
  History,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  ArrowRight,
  Send,
  Calendar,
  Radio,
  Navigation,
  Compass,
} from 'lucide-react';
import { timeAgo } from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';
import PriorityBadge from '../ui/PriorityBadge';
import { getShipmentById, updateShipmentStatus } from '../../services/shipmentApi';
import { useShipmentRoom } from '../../context/SocketContext';
import {
  adaptShipment,
  formatBackendShipmentStatus,
  toBackendShipmentStatus,
} from '../../services/apiAdapters';

/**
 * Valid shipment lifecycle transitions matching backend state machine.
 */
const VALID_TRANSITIONS = {
  CREATED: ['ASSIGNED', 'IN_TRANSIT', 'DELAYED'],
  ASSIGNED: ['CREATED', 'IN_TRANSIT', 'DELAYED'],
  IN_TRANSIT: ['DELAYED', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED'],
  DELIVERED: [], // Terminal delivery state
};

/**
 * Shipment details drawer — slides in from the right.
 * Supports live backend detail retrieval, real-time Socket.IO subscriptions,
 * and status lifecycle mutations.
 */
export default function ShipmentDrawer({ shipment: initialShipment, onClose, onShipmentUpdated }) {
  const [shipment, setShipment] = useState(initialShipment);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Status mutation state
  const [selectedStatus, setSelectedStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [statusSuccess, setStatusSuccess] = useState(null);

  // Real-time room subscription using canonical backend shipment ID
  const canonicalRoomId = initialShipment?.backendId || initialShipment?.id;
  const { isJoined, joinError, lastUpdate, lastLocation, isConnected } = useShipmentRoom(canonicalRoomId);

  // Sync prop changes
  useEffect(() => {
    setShipment(initialShipment);
    setStatusError(null);
    setStatusSuccess(null);
    setStatusNotes('');
  }, [initialShipment]);

  // Apply real-time shipment status/assignment updates
  useEffect(() => {
    if (!lastUpdate) return;

    setShipment((prev) => {
      if (!prev) return prev;
      const formattedStatus = formatBackendShipmentStatus(lastUpdate.status);
      const updatedShipment = {
        ...prev,
        status: formattedStatus,
        rawStatus: lastUpdate.status,
        updatedAt: lastUpdate.timestamp || new Date().toISOString(),
        ...(lastUpdate.driver && {
          driver: {
            ...prev.driver,
            id: lastUpdate.driver.id,
            name: lastUpdate.driver.name,
            phone: lastUpdate.driver.phone || prev.driver?.phone,
          },
        }),
        ...(lastUpdate.vehicle && {
          vehicle: {
            ...prev.vehicle,
            id: lastUpdate.vehicle.id,
            registrationNumber: lastUpdate.vehicle.registrationNumber,
            regNumber: lastUpdate.vehicle.registrationNumber,
            type: lastUpdate.vehicle.type || prev.vehicle?.type,
          },
        }),
        activities: [
          {
            description: lastUpdate.description || `Shipment status updated to ${formattedStatus}`,
            createdAt: lastUpdate.timestamp || new Date().toISOString(),
            type: 'STATUS_CHANGE',
            actor: 'System / Real-Time',
          },
          ...(prev.activities || []),
        ],
      };

      if (typeof onShipmentUpdated === 'function') {
        onShipmentUpdated(updatedShipment);
      }

      return updatedShipment;
    });
  }, [lastUpdate, onShipmentUpdated]);

  // Handle escape key
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Fetch full live shipment record from backend if ID is present
  useEffect(() => {
    let isMounted = true;
    const backendId = initialShipment?.backendId || initialShipment?.id;

    if (!backendId) return;

    async function loadFreshDetail() {
      try {
        setLoadingDetail(true);
        const res = await getShipmentById(backendId);
        if (isMounted && res?.data) {
          const adapted = adaptShipment(res.data);
          setShipment(adapted);
        }
      } catch {
        // Fallback silently to initial shipment if single-record fetch fails
      } finally {
        if (isMounted) setLoadingDetail(false);
      }
    }

    loadFreshDetail();

    return () => {
      isMounted = false;
    };
  }, [initialShipment?.backendId, initialShipment?.id]);

  if (!shipment) return null;

  // Resolve current status enum (e.g. IN_TRANSIT)
  const rawStatus =
    shipment.rawStatus ||
    toBackendShipmentStatus(shipment.status) ||
    'CREATED';

  const allowedNextStatuses = VALID_TRANSITIONS[rawStatus] || [];
  const isTerminalDelivered = rawStatus === 'DELIVERED';

  // Safely resolve driver and vehicle relations directly from backend shipment
  const driver = shipment.driver || null;
  const vehicle = shipment.vehicle || null;

  // Resolve activity timeline events safely
  const directActivities = Array.isArray(shipment.activities) ? shipment.activities : [];

  const timelineEvents = directActivities.length > 0
    ? directActivities.map(a => ({
        title: a.message || a.description,
        time: a.timestamp || a.createdAt,
        type: a.type || 'activity',
        actor: a.actor,
      }))
    : [
        {
          title: `Shipment ${shipment.trackingNumber || shipment.id} created (${shipment.origin} to ${shipment.destination})`,
          time: shipment.createdAt,
          type: 'created',
          actor: 'Dispatcher',
        },
        ...(driver
          ? [
              {
                title: `Assigned to driver ${driver.name}`,
                time: shipment.updatedAt || shipment.createdAt,
                type: 'assignment',
                actor: 'System',
              },
            ]
          : []),
        {
          title: `Current status: ${shipment.status}`,
          time: shipment.updatedAt || shipment.createdAt,
          type: 'status',
          actor: 'System',
        },
      ];

  // Handle status update submission
  async function handleStatusUpdate(e) {
    e.preventDefault();
    const targetStatus = selectedStatus;
    if (!targetStatus) {
      setStatusError('Please select a target status.');
      return;
    }

    const backendId = shipment.backendId || shipment.id;
    if (!backendId) {
      setStatusError('Missing backend ID for this shipment.');
      return;
    }

    try {
      setUpdatingStatus(true);
      setStatusError(null);
      setStatusSuccess(null);

      const res = await updateShipmentStatus(backendId, {
        status: targetStatus,
        actor: 'Dispatcher',
        notes: statusNotes.trim() || undefined,
      });

      if (res?.data) {
        const updated = adaptShipment(res.data);
        setShipment(updated);
        setStatusSuccess(res.message || `Status successfully updated to ${formatBackendShipmentStatus(targetStatus)}.`);
        setSelectedStatus('');
        setStatusNotes('');

        // Notify parent list to refresh live table and summary KPIs
        if (typeof onShipmentUpdated === 'function') {
          onShipmentUpdated(updated);
        }
      }
    } catch (err) {
      setStatusError(err.message || 'Failed to update shipment status. Please try again.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <>
      <div className="drawer-overlay" onClick={onClose} aria-label="Close shipment details backdrop" />
      <div
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Shipment ${shipment.trackingNumber || shipment.id} details`}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-navy-200 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-lg font-bold text-navy-900 font-mono">
                {shipment.trackingNumber || shipment.id}
              </h2>
              <PriorityBadge priority={shipment.priority || 'Medium'} />
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={shipment.status} />
              {loadingDetail && (
                <span className="inline-flex items-center gap-1 text-[11px] text-accent font-medium">
                  <RefreshCw size={11} className="animate-spin" /> Syncing...
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-navy-500 hover:text-navy-900 transition rounded-lg hover:bg-navy-100"
            aria-label="Close drawer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Live Data Connection Indicator & Room Status */}
          {shipment.backendId ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center justify-between gap-2.5 text-xs text-emerald-800">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={16} className="text-emerald-600 flex-shrink-0" />
                <div>
                  <span className="font-semibold">Live Backend Record</span>
                  <span className="text-emerald-600 ml-1">&middot; ID: {shipment.backendId.slice(0, 14)}...</span>
                </div>
              </div>
              {isJoined && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200/80 text-emerald-900 flex-shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  Room Subscribed
                </span>
              )}
            </div>
          ) : (
            <div className="bg-navy-50 border border-navy-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-navy-600">
              <ShieldAlert size={16} className="text-accent flex-shrink-0" />
              <span>Simulated logistics data &middot; Demo environment</span>
            </div>
          )}

          {/* Room Join Error Notice */}
          {joinError && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-semibold">Tracking Subscription Notice:</span>
                <p className="mt-0.5 text-amber-800">{joinError}</p>
              </div>
            </div>
          )}

          {/* Simulated GPS Telemetry Section (Active during IN_TRANSIT and DELAYED) */}
          {(['IN_TRANSIT', 'DELAYED'].includes(rawStatus) || lastLocation) && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Radio size={15} className={`text-accent ${isConnected && !joinError ? 'animate-pulse' : ''}`} />
                  <h3 className="text-xs font-semibold text-navy-900 uppercase tracking-wider">
                    Simulated GPS Telemetry
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {!isConnected ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-navy-100 text-navy-700 border border-navy-300">
                      OFFLINE
                    </span>
                  ) : lastLocation?.timestamp && Date.now() - new Date(lastLocation.timestamp).getTime() > 15000 ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      SIGNAL DELAY (STALE)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      FEED LIVE
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    SIMULATED
                  </span>
                </div>
              </div>

              {!isConnected && lastLocation && (
                <div className="mb-2 px-2.5 py-1 rounded bg-amber-50/90 border border-amber-200 text-[11px] text-amber-800 font-medium">
                  Feed disconnected — displaying last known coordinates.
                </div>
              )}

              <p className="text-[11px] text-navy-600 mb-3">
                Controlled coordinates along South Indian route corridors. This is a developer simulation and does not represent physical hardware devices.
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs bg-white p-3 rounded-lg border border-blue-100">
                <div>
                  <p className="text-[10px] uppercase font-bold text-navy-400">Coordinates</p>
                  <p className="font-mono font-semibold text-navy-800 mt-0.5">
                    {lastLocation
                      ? `${lastLocation.latitude?.toFixed(4)}° N, ${lastLocation.longitude?.toFixed(4)}° E`
                      : !isConnected
                      ? 'Offline'
                      : 'Connecting to feed...'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-navy-400">Speed & Heading</p>
                  <p className="font-semibold text-navy-800 mt-0.5">
                    {lastLocation
                      ? `${lastLocation.speedKmh} km/h • ${lastLocation.heading}°`
                      : !isConnected
                      ? 'No signal'
                      : 'Awaiting ping...'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-navy-400">Data Source</p>
                  <p className="font-semibold text-accent mt-0.5">
                    {lastLocation?.source || 'SIMULATED'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-navy-400">Last Telemetry Ping</p>
                  <p className="font-semibold text-navy-700 mt-0.5" title={lastLocation?.timestamp || ''}>
                    {lastLocation ? timeAgo(lastLocation.timestamp) : 'Pending first tick'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Route Section */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Route</h3>
            <div className="flex items-start gap-3 bg-white p-3 border border-navy-100 rounded-xl shadow-xs">
              <div className="flex flex-col items-center pt-1">
                <div className="w-3 h-3 rounded-full bg-accent ring-2 ring-accent/20" />
                <div className="w-0.5 h-10 bg-navy-200" />
                <div className="w-3 h-3 rounded-full bg-status-good ring-2 ring-status-good/20" />
              </div>
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{shipment.origin}</p>
                  <p className="text-xs text-navy-500">Origin dispatch point</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-navy-900">{shipment.destination}</p>
                  <p className="text-xs text-navy-500">Destination location</p>
                </div>
              </div>
            </div>
          </div>

          {/* Status Update / Lifecycle Control Section */}
          <div className="bg-navy-50/70 border border-navy-200 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-navy-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <ArrowRight size={14} className="text-accent" /> Lifecycle Status Transition
            </h3>

            {isTerminalDelivered ? (
              <div className="p-3 bg-emerald-100/60 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle size={16} className="text-emerald-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">Delivery Finalized (Terminal State)</p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    This shipment is marked as Delivered. According to TrackFlow logistics rules, no further lifecycle transitions are allowed.
                  </p>
                </div>
              </div>
            ) : allowedNextStatuses.length === 0 ? (
              <p className="text-xs text-navy-500 italic">No available status transitions for this shipment.</p>
            ) : (
              <form onSubmit={handleStatusUpdate} className="space-y-3 mt-3">
                {/* Target Status Selector */}
                <div>
                  <label htmlFor="target-status-select" className="block text-xs font-medium text-navy-700 mb-1.5">
                    Select Next Valid Status:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {allowedNextStatuses.map(statusVal => (
                      <button
                        key={statusVal}
                        type="button"
                        onClick={() => setSelectedStatus(statusVal)}
                        className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition text-center ${
                          selectedStatus === statusVal
                            ? 'bg-accent text-white border-accent shadow-xs'
                            : 'bg-white text-navy-700 border-navy-200 hover:bg-navy-100'
                        }`}
                      >
                        {formatBackendShipmentStatus(statusVal)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Notes */}
                <div>
                  <label htmlFor="status-notes-input" className="block text-xs font-medium text-navy-700 mb-1">
                    Transition Notes / Reason <span className="text-navy-400 font-normal">(optional)</span>:
                  </label>
                  <input
                    id="status-notes-input"
                    type="text"
                    value={statusNotes}
                    onChange={e => setStatusNotes(e.target.value)}
                    placeholder="e.g. Departed warehouse, Weather delay, Signed by client"
                    maxLength={255}
                    className="w-full text-xs px-3 py-2 bg-white border border-navy-200 rounded-lg text-navy-800 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>

                {/* Feedback Messages */}
                {statusError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-status-danger flex items-start gap-1.5">
                    <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                    <span>{statusError}</span>
                  </div>
                )}
                {statusSuccess && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-1.5">
                    <CheckCircle size={14} className="mt-0.5 flex-shrink-0" />
                    <span>{statusSuccess}</span>
                  </div>
                )}

                {/* Submit Action */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={!selectedStatus || updatingStatus}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-accent text-white text-xs font-semibold rounded-lg hover:bg-accent-dark transition disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                  >
                    {updatingStatus ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>Updating via Backend...</span>
                      </>
                    ) : (
                      <>
                        <Send size={13} />
                        <span>Update Status to {selectedStatus ? formatBackendShipmentStatus(selectedStatus) : '...'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Details Grid */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Specifications</h3>
            <div className="grid grid-cols-2 gap-3">
              <InfoItem icon={Package} label="Cargo Weight" value={shipment.weight || 'N/A'} />
              <InfoItem
                icon={Clock}
                label="Estimated Delivery"
                value={shipment.eta ? timeAgo(shipment.eta) : 'Pending'}
              />
              <InfoItem icon={Calendar} label="Created" value={timeAgo(shipment.createdAt)} />
              <InfoItem icon={Clock} label="Last Update" value={timeAgo(shipment.updatedAt)} />
            </div>
          </div>

          {/* Driver Details */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Assigned Driver</h3>
            {driver ? (
              <div className="flex items-center gap-3 p-3 bg-navy-50 border border-navy-100 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <User size={18} className="text-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-navy-900">{driver.name}</p>
                  <p className="text-xs text-navy-500">
                    {driver.phone || 'Phone not registered'}
                  </p>
                  {driver.licenseNumber || driver.licenseNo ? (
                    <p className="text-[11px] text-navy-400 mt-0.5">
                      License: {driver.licenseNumber || driver.licenseNo}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-navy-50 border border-navy-100 rounded-xl text-xs text-navy-500 italic">
                No driver assigned yet.
              </div>
            )}
          </div>

          {/* Vehicle Details */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Assigned Vehicle</h3>
            {vehicle ? (
              <div className="flex items-center gap-3 p-3 bg-navy-50 border border-navy-100 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0">
                  <Truck size={18} className="text-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-navy-900 font-mono">
                    {vehicle.registrationNumber || vehicle.regNumber}
                  </p>
                  <p className="text-xs text-navy-500">
                    {vehicle.type} {vehicle.capacity ? `&middot; ${vehicle.capacity}` : ''}
                  </p>
                  {typeof vehicle.fuelLevel === 'number' && (
                    <p className="text-[11px] text-navy-400 mt-0.5">Fuel Level: {vehicle.fuelLevel}%</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3 bg-navy-50 border border-navy-100 rounded-xl text-xs text-navy-500 italic">
                No vehicle assigned yet.
              </div>
            )}
          </div>

          {/* Event Timeline */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <History size={14} /> Shipment Event History
            </h3>
            <div className="space-y-3 pl-2 border-l-2 border-navy-200">
              {timelineEvents.map((ev, idx) => (
                <div key={idx} className="relative pl-4">
                  <div className="absolute -left-[13px] top-1 w-2.5 h-2.5 rounded-full bg-accent ring-4 ring-white" />
                  <p className="text-xs font-medium text-navy-800">{ev.title}</p>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-navy-400">
                    <span>{timeAgo(ev.time)}</span>
                    {ev.actor && <span>&middot; by {ev.actor}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function InfoItem({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2 p-2.5 bg-navy-50/70 border border-navy-100 rounded-lg">
      <Icon size={14} className="text-navy-400 mt-0.5 flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-navy-500 uppercase tracking-tight">{label}</p>
        <p className="text-xs sm:text-sm font-semibold text-navy-900 truncate">{value}</p>
      </div>
    </div>
  );
}
