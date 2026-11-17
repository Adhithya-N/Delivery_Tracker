import { useState, useEffect } from 'react';
import {
  X,
  Truck,
  User,
  Package,
  MapPin,
  Fuel,
  Wrench,
  ShieldCheck,
  ShieldAlert,
  Clock,
  FileText,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  History,
} from 'lucide-react';
import { timeAgo, formatVehicleStatus, getVehicleStatusVariant } from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';
import { getVehicleById, updateVehicleStatus } from '../../services/vehicleApi';
import { adaptVehicle, toBackendVehicleStatus } from '../../services/apiAdapters';

/**
 * Vehicle Details Side Drawer
 * Supports live backend details, shipment assignments, and status updates via PATCH /api/vehicles/:id/status.
 */
export default function VehicleDrawer({ vehicle: initialVehicle, onClose, onVehicleUpdated }) {
  const [vehicle, setVehicle] = useState(initialVehicle);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Status mutation state
  const [selectedStatus, setSelectedStatus] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [statusSuccess, setStatusSuccess] = useState(null);

  useEffect(() => {
    setVehicle(initialVehicle);
    setStatusError(null);
    setStatusSuccess(null);
    setSelectedStatus('');
  }, [initialVehicle]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Load fresh detail from PostgreSQL
  useEffect(() => {
    let isMounted = true;
    const backendId = initialVehicle?.backendId || initialVehicle?.id;
    if (!backendId) return;

    async function loadFresh() {
      try {
        setLoadingDetail(true);
        const res = await getVehicleById(backendId);
        if (isMounted && res?.data) {
          const adapted = adaptVehicle(res.data);
          setVehicle(adapted);
        }
      } catch {
        // Fallback silently to initial vehicle
      } finally {
        if (isMounted) setLoadingDetail(false);
      }
    }

    loadFresh();

    return () => {
      isMounted = false;
    };
  }, [initialVehicle?.backendId, initialVehicle?.id]);

  if (!vehicle) return null;

  // Find active shipment: check backend vehicle shipments safely
  const activeShipment =
    vehicle.shipments?.find(s => s.status !== 'Delivered' && s.rawStatus !== 'DELIVERED') || null;

  const statusText = formatVehicleStatus(vehicle.status);
  const statusVariant = getVehicleStatusVariant(vehicle.status);

  // Handle status update
  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!selectedStatus) return;

    const backendId = vehicle.backendId || vehicle.id;
    if (!backendId) return;

    try {
      setIsUpdatingStatus(true);
      setStatusError(null);
      setStatusSuccess(null);

      const targetBackendStatus = toBackendVehicleStatus(selectedStatus);
      const res = await updateVehicleStatus(backendId, {
        status: targetBackendStatus,
        actor: 'Fleet Manager',
      });

      if (res?.data) {
        const updated = adaptVehicle(res.data);
        setVehicle(prev => ({ ...prev, ...updated, status: selectedStatus.toLowerCase() }));
        setStatusSuccess(res.message || `Status updated to ${selectedStatus}.`);
        setSelectedStatus('');
        if (typeof onVehicleUpdated === 'function') {
          onVehicleUpdated(updated);
        }
      }
    } catch (err) {
      setStatusError(err.message || 'Failed to update vehicle status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  return (
    <>
      <div className="drawer-overlay" onClick={onClose} aria-label="Close vehicle details backdrop" />
      <div
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Vehicle ${vehicle.regNumber} details`}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 bg-white border-b border-navy-200 px-6 py-4 flex items-center justify-between z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-lg font-bold text-navy-900 font-mono">{vehicle.regNumber}</h2>
              <span className="text-xs font-mono font-medium px-2 py-0.5 bg-navy-100 text-navy-700 rounded">
                {vehicle.backendId ? vehicle.backendId.slice(0, 10) + '...' : vehicle.id}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`badge badge-${statusVariant}`}>{statusText}</span>
              <span className="text-xs text-navy-500 font-medium">{vehicle.type}</span>
              {loadingDetail && (
                <span className="inline-flex items-center gap-1 text-[11px] text-accent">
                  <RefreshCw size={11} className="animate-spin" /> Syncing...
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-navy-500 hover:text-navy-900 transition rounded-lg hover:bg-navy-100"
            aria-label="Close vehicle details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Backend Connection Indicator */}
          {vehicle.backendId ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-emerald-800">
              <ShieldCheck size={16} className="text-emerald-600 flex-shrink-0" />
              <div>
                <span className="font-semibold">Live PostgreSQL Vehicle Record</span>
                <span className="text-emerald-600 ml-1">&middot; ID: {vehicle.backendId.slice(0, 14)}...</span>
              </div>
            </div>
          ) : (
            <div className="bg-navy-50 border border-navy-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-navy-600">
              <ShieldAlert size={16} className="text-accent flex-shrink-0" />
              <span>Simulated vehicle telemetry &middot; Demo environment</span>
            </div>
          )}

          {/* Status Change Control Panel */}
          <div className="bg-navy-50/70 border border-navy-200 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-navy-700 uppercase tracking-wider mb-2">
              Update Fleet Status
            </h3>
            <form onSubmit={handleStatusUpdate} className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {['available', 'in_transit', 'maintenance', 'off_duty'].map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStatus(st)}
                    className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition text-center capitalize ${
                      selectedStatus === st
                        ? 'bg-accent text-white border-accent shadow-xs'
                        : 'bg-white text-navy-700 border-navy-200 hover:bg-navy-100'
                    }`}
                  >
                    {formatVehicleStatus(st)}
                  </button>
                ))}
              </div>

              {statusError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-status-danger flex items-start gap-1.5">
                  <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                  <span>{statusError}</span>
                </div>
              )}
              {statusSuccess && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-1.5">
                  <CheckCircle2 size={14} className="mt-0.5 flex-shrink-0" />
                  <span>{statusSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!selectedStatus || isUpdatingStatus}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-accent text-white text-xs font-semibold rounded-lg hover:bg-accent-dark transition disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
              >
                {isUpdatingStatus ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Updating Status...</span>
                  </>
                ) : (
                  <>
                    <Send size={13} />
                    <span>Apply Status Change</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Location & Status Card */}
          <div className="bg-white border border-navy-100 rounded-xl p-4 space-y-3 shadow-xs">
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider">
              Last Known Position (Simulated GPS)
            </h3>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center flex-shrink-0">
                <MapPin size={18} className="text-accent" />
              </div>
              <div>
                <p className="text-sm font-semibold text-navy-900">{vehicle.currentLocation || 'Central Yard Hub'}</p>
                <p className="text-xs text-navy-400">Recorded {timeAgo(vehicle.lastUpdated || vehicle.updatedAt)}</p>
              </div>
            </div>
          </div>

          {/* Vehicle Metadata Grid */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
              Vehicle Specifications
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <InfoItem icon={Truck} label="Payload Capacity" value={vehicle.capacity || 'Standard'} />
              <InfoItem icon={Fuel} label="Fuel Tank Level" value={`${vehicle.fuelLevel || 75}%`} />
              <InfoItem icon={Clock} label="Last Service" value={timeAgo(vehicle.lastServiceDate)} />
              <InfoItem icon={FileText} label="Fleet Notes" value={vehicle.notes || 'Routine check OK'} />
            </div>
          </div>

          {/* Active Delivery Route */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
              Active Shipment Assignment
            </h3>
            {activeShipment ? (
              <div className="p-4 bg-navy-50 border border-navy-100 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-navy-900">
                    {activeShipment.trackingNumber || activeShipment.id}
                  </span>
                  <StatusBadge status={activeShipment.status} />
                </div>
                <div>
                  <p className="text-xs text-navy-500">Route</p>
                  <p className="text-sm font-semibold text-navy-900">
                    {activeShipment.origin} &rarr; {activeShipment.destination}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-navy-600 pt-2 border-t border-navy-200/60">
                  <span>Weight: {activeShipment.weight || 'Standard'}</span>
                  <span>ETA: {activeShipment.eta ? timeAgo(activeShipment.eta) : 'In Transit'}</span>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-navy-50 border border-navy-100 rounded-xl text-xs text-navy-500 italic">
                Vehicle is currently unassigned to active delivery routes.
              </div>
            )}
          </div>

          {/* Activity / Audit History */}
          {Array.isArray(vehicle.activities) && vehicle.activities.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <History size={14} /> Fleet Event History
              </h3>
              <div className="space-y-3 pl-2 border-l-2 border-navy-200">
                {vehicle.activities.map((ev, idx) => (
                  <div key={idx} className="relative pl-4">
                    <div className="absolute -left-[13px] top-1 w-2.5 h-2.5 rounded-full bg-accent ring-4 ring-white" />
                    <p className="text-xs font-medium text-navy-800">{ev.message || ev.description}</p>
                    <p className="text-[11px] text-navy-400 mt-0.5">{timeAgo(ev.timestamp || ev.createdAt)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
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
        <p className="text-sm font-semibold text-navy-900 truncate">{value}</p>
      </div>
    </div>
  );
}
