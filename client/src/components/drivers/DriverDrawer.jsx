import { useState, useEffect } from 'react';
import {
  X,
  User,
  Phone,
  Award,
  ShieldCheck,
  ShieldAlert,
  Star,
  Truck,
  MapPin,
  CheckCircle2,
  FileBadge,
  Calendar,
  RefreshCw,
  Send,
  AlertTriangle,
  History,
  Package,
} from 'lucide-react';
import { formatDriverStatus, getDriverStatusVariant, timeAgo } from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';
import { getDriverById, updateDriverStatus } from '../../services/driverApi';
import { adaptDriver, toBackendDriverStatus } from '../../services/apiAdapters';

/**
 * Driver Details Side Drawer
 * Supports live backend details, shipment assignments, and status updates via PATCH /api/drivers/:id/status.
 */
export default function DriverDrawer({ driver: initialDriver, onClose, onDriverUpdated }) {
  const [driver, setDriver] = useState(initialDriver);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Status mutation state
  const [selectedStatus, setSelectedStatus] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [statusSuccess, setStatusSuccess] = useState(null);

  useEffect(() => {
    setDriver(initialDriver);
    setStatusError(null);
    setStatusSuccess(null);
    setSelectedStatus('');
  }, [initialDriver]);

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
    const backendId = initialDriver?.backendId || initialDriver?.id;
    if (!backendId) return;

    async function loadFresh() {
      try {
        setLoadingDetail(true);
        const res = await getDriverById(backendId);
        if (isMounted && res?.data) {
          const adapted = adaptDriver(res.data);
          setDriver(adapted);
        }
      } catch {
        // Fallback silently to initial driver
      } finally {
        if (isMounted) setLoadingDetail(false);
      }
    }

    loadFresh();

    return () => {
      isMounted = false;
    };
  }, [initialDriver?.backendId, initialDriver?.id]);

  if (!driver) return null;

  const initials = driver.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  // Active shipment: check backend driver shipments
  const activeShipment =
    driver.shipments?.find(s => s.status !== 'Delivered' && s.rawStatus !== 'DELIVERED') || null;

  const statusText = formatDriverStatus(driver.status);
  const statusVariant = getDriverStatusVariant(driver.status);

  // Handle status update
  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!selectedStatus) return;

    const backendId = driver.backendId || driver.id;
    if (!backendId) return;

    try {
      setIsUpdatingStatus(true);
      setStatusError(null);
      setStatusSuccess(null);

      const targetBackendStatus = toBackendDriverStatus(selectedStatus);
      const res = await updateDriverStatus(backendId, {
        status: targetBackendStatus,
        actor: 'Fleet Manager',
      });

      if (res?.data) {
        const updated = adaptDriver(res.data);
        setDriver(prev => ({ ...prev, ...updated, status: selectedStatus.toLowerCase() }));
        setStatusSuccess(res.message || `Status updated to ${selectedStatus}.`);
        setSelectedStatus('');
        if (typeof onDriverUpdated === 'function') {
          onDriverUpdated(updated);
        }
      }
    } catch (err) {
      setStatusError(err.message || 'Failed to update driver status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  return (
    <>
      <div className="drawer-overlay" onClick={onClose} aria-label="Close driver details backdrop" />
      <div
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Driver ${driver.name} details`}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 bg-white border-b border-navy-200 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-accent text-white font-bold text-base flex items-center justify-center shadow-xs">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <h2 className="text-lg font-bold text-navy-900">{driver.name}</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge badge-${statusVariant}`}>{statusText}</span>
                <span className="flex items-center text-xs font-bold text-amber-600 gap-1">
                  <Star size={13} className="fill-amber-400 text-amber-400" />
                  {driver.rating} / 5.0
                </span>
                {loadingDetail && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-accent">
                    <RefreshCw size={11} className="animate-spin" /> Syncing...
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-navy-500 hover:text-navy-900 transition rounded-lg hover:bg-navy-100"
            aria-label="Close driver details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Backend Connection Indicator */}
          {driver.backendId ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-emerald-800">
              <ShieldCheck size={16} className="text-emerald-600 flex-shrink-0" />
              <div>
                <span className="font-semibold">Live PostgreSQL Driver Profile</span>
                <span className="text-emerald-600 ml-1">&middot; ID: {driver.backendId.slice(0, 14)}...</span>
              </div>
            </div>
          ) : (
            <div className="bg-navy-50 border border-navy-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-navy-600">
              <ShieldAlert size={16} className="text-accent flex-shrink-0" />
              <span>Simulated driver profile &middot; Demo contact numbers</span>
            </div>
          )}

          {/* Status Change Control Panel */}
          <div className="bg-navy-50/70 border border-navy-200 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-navy-700 uppercase tracking-wider mb-2">
              Update Duty Status
            </h3>
            <form onSubmit={handleStatusUpdate} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {['available', 'on_trip', 'off_duty'].map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStatus(st)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition text-center capitalize ${
                      selectedStatus === st
                        ? 'bg-accent text-white border-accent shadow-xs'
                        : 'bg-white text-navy-700 border-navy-200 hover:bg-navy-100'
                    }`}
                  >
                    {formatDriverStatus(st)}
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
                    <span>Updating Driver Status...</span>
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

          {/* Contact & Professional Info Grid */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
              Driver Information
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <InfoItem icon={Phone} label="Contact Phone" value={driver.phone || 'N/A'} />
              <InfoItem icon={FileBadge} label="DL License No" value={driver.licenseNumber || driver.licenseNo || 'Pending'} />
              <InfoItem icon={MapPin} label="Home Base Hub" value={driver.baseCity || 'Central Hub'} />
              <InfoItem icon={Calendar} label="Experience" value={driver.experience || '3+ Years'} />
            </div>
          </div>

          {/* Performance Summary */}
          <div className="bg-white border border-navy-200 rounded-xl p-4 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider">
              Performance & Delivery Stats
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-status-good-bg/60 border border-status-good/20 rounded-lg">
                <div className="flex items-center gap-2 text-status-good mb-1">
                  <CheckCircle2 size={16} />
                  <span className="text-xs font-semibold">Completed Shipments</span>
                </div>
                <p className="text-2xl font-bold text-navy-900">{driver.completedDeliveries || 0}</p>
                <p className="text-[11px] text-navy-500 mt-0.5">Lifetime fulfilled trips</p>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200/60 rounded-lg">
                <div className="flex items-center gap-2 text-amber-700 mb-1">
                  <Award size={16} />
                  <span className="text-xs font-semibold">Driver Rating</span>
                </div>
                <p className="text-2xl font-bold text-navy-900">
                  {driver.rating} <span className="text-sm font-normal text-navy-500">/ 5.0</span>
                </p>
                <p className="text-[11px] text-navy-500 mt-0.5">Based on dispatcher reviews</p>
              </div>
            </div>
          </div>

          {/* Active Delivery Assignment */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
              Current Delivery Assignment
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
                  <span>ETA: {activeShipment.eta ? timeAgo(activeShipment.eta) : 'In Progress'}</span>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-navy-50 border border-navy-100 rounded-xl text-xs text-navy-500 italic">
                Driver is currently not assigned to an active delivery route.
              </div>
            )}
          </div>

          {/* Activity / Audit History */}
          {Array.isArray(driver.activities) && driver.activities.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                <History size={14} /> Driver Event History
              </h3>
              <div className="space-y-3 pl-2 border-l-2 border-navy-200">
                {driver.activities.map((ev, idx) => (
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
      <div>
        <p className="text-[11px] font-medium text-navy-500 uppercase tracking-tight">{label}</p>
        <p className="text-sm font-semibold text-navy-900">{value}</p>
      </div>
    </div>
  );
}
