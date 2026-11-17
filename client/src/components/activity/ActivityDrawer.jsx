import { useEffect } from 'react';
import {
  X,
  Clock,
  Package,
  User,
  Truck,
  ShieldAlert,
  Calendar,
  Layers,
  Cpu,
  PackagePlus,
  RefreshCw,
  UserCheck,
  CheckCircle,
  AlertTriangle,
  Activity,
} from 'lucide-react';
import {
  timeAgo,
  formatTimestamp,
  formatActivityType,
  getActivityActor,
  getActivityVariant,
} from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';
import PriorityBadge from '../ui/PriorityBadge';

const iconMap = {
  shipment_created:   PackagePlus,
  status_change:      RefreshCw,
  driver_assigned:    UserCheck,
  delivery_completed: CheckCircle,
  vehicle_alert:      AlertTriangle,
};

const variantBadgeClasses = {
  good:    'badge-good',
  warning: 'badge-warning',
  danger:  'badge-danger',
  accent:  'badge-accent',
  neutral: 'badge-neutral',
};

/**
 * Activity event details drawer — slides in from the right.
 * Closes on Esc key, backdrop click, or close button.
 * Resolves relational entities (shipment, driver, vehicle) directly from backend relations.
 */
export default function ActivityDrawer({ activity, onClose }) {
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  if (!activity) return null;

  const Icon = iconMap[activity.type] || Activity;
  const variant = getActivityVariant(activity.type);
  const badgeClass = variantBadgeClasses[variant] || 'badge-neutral';
  const typeLabel = formatActivityType(activity.type);
  const actor = getActivityActor(activity);

  // Relational entity resolution directly from backend populated relations
  const shipment = activity.shipment || null;
  const driver = activity.driver || shipment?.driver || null;
  const vehicle = activity.vehicle || shipment?.vehicle || null;

  return (
    <>
      <div
        className="drawer-overlay"
        onClick={onClose}
        aria-label="Close activity details backdrop"
      />
      <div
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Activity event ${activity.id} details`}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-navy-200 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
              variant === 'good' ? 'bg-status-good-bg text-status-good' :
              variant === 'warning' ? 'bg-status-warning-bg text-status-warning' :
              variant === 'danger' ? 'bg-status-danger-bg text-status-danger' :
              variant === 'accent' ? 'bg-accent-50 text-accent' :
              'bg-navy-100 text-navy-600'
            }`}>
              <Icon size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-navy-900">{activity.id}</span>
                <span className={`badge ${badgeClass}`}>{typeLabel}</span>
              </div>
              <p className="text-xs text-navy-500 mt-0.5">{timeAgo(activity.timestamp)}</p>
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

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Operational Audit Notice */}
          <div className="bg-navy-50 border border-navy-200 rounded-lg p-3 flex items-center gap-2.5 text-xs text-navy-600">
            <ShieldAlert size={16} className="text-accent flex-shrink-0" />
            <span>Operational audit event &middot; PostgreSQL relational record</span>
          </div>

          {/* Description Block */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-2">Event Description</h3>
            <div className="p-4 bg-white border border-navy-200 rounded-xl shadow-xs">
              <p className="text-sm font-medium text-navy-800 leading-relaxed">{activity.message}</p>
            </div>
          </div>

          {/* Event Metadata Grid */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Event Metadata</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg">
                <div className="flex items-center gap-1.5 text-navy-400 mb-1">
                  <Calendar size={13} />
                  <span className="text-[11px] font-medium uppercase tracking-tight text-navy-500">Timestamp</span>
                </div>
                <p className="text-xs font-semibold text-navy-900">{formatTimestamp(activity.timestamp)}</p>
              </div>

              <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg">
                <div className="flex items-center gap-1.5 text-navy-400 mb-1">
                  <Clock size={13} />
                  <span className="text-[11px] font-medium uppercase tracking-tight text-navy-500">Relative Time</span>
                </div>
                <p className="text-xs font-semibold text-navy-900">{timeAgo(activity.timestamp)}</p>
              </div>

              <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg">
                <div className="flex items-center gap-1.5 text-navy-400 mb-1">
                  <Cpu size={13} />
                  <span className="text-[11px] font-medium uppercase tracking-tight text-navy-500">Source / Actor</span>
                </div>
                <p className="text-xs font-semibold text-navy-900">{actor}</p>
              </div>

              <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg">
                <div className="flex items-center gap-1.5 text-navy-400 mb-1">
                  <Layers size={13} />
                  <span className="text-[11px] font-medium uppercase tracking-tight text-navy-500">Category</span>
                </div>
                <p className="text-xs font-semibold text-navy-900">{typeLabel}</p>
              </div>
            </div>
          </div>

          {/* Related Entities Section */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">Related Entities</h3>
            <div className="space-y-3">
              {/* Related Shipment */}
              {shipment || activity.shipmentId ? (
                <div className="p-3.5 bg-white border border-navy-200 rounded-xl shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-md bg-accent-50 text-accent flex items-center justify-center">
                        <Package size={14} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-navy-900 font-mono">
                          {shipment?.trackingNumber || shipment?.id || activity.shipmentId}
                        </span>
                        <span className="text-[11px] text-navy-500 ml-2">Shipment Record</span>
                      </div>
                    </div>
                    {shipment?.status && <StatusBadge status={shipment.status} />}
                  </div>
                  {shipment && (
                    <div className="pt-2 border-t border-navy-100 text-xs text-navy-600 space-y-1">
                      {(shipment.origin || shipment.destination) && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Route:</span>
                          <span className="font-medium text-navy-800">{shipment.origin || 'N/A'} &rarr; {shipment.destination || 'N/A'}</span>
                        </div>
                      )}
                      {shipment.priority && (
                        <div className="flex justify-between items-center">
                          <span className="text-navy-500">Priority:</span>
                          <PriorityBadge priority={shipment.priority || 'Low'} />
                        </div>
                      )}
                      {shipment.weight && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Cargo Weight:</span>
                          <span className="font-medium text-navy-800">{shipment.weight}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-navy-50/50 border border-navy-100 rounded-lg text-xs text-navy-400 italic">
                  No linked shipment identifier.
                </div>
              )}

              {/* Related Driver */}
              {driver || activity.driverId ? (
                <div className="p-3.5 bg-white border border-navy-200 rounded-xl shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-md bg-status-good-bg text-status-good flex items-center justify-center">
                        <User size={14} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-navy-900">
                          {driver?.name || activity.driverId}
                        </span>
                        <span className="text-[11px] text-navy-500 ml-2">
                          ({driver?.id || activity.driverId})
                        </span>
                      </div>
                    </div>
                    {driver?.status && (
                      <span className="text-xs text-status-good font-semibold bg-status-good-bg px-2 py-0.5 rounded-full">
                        {driver.status === 'on_trip' || driver.status === 'ON_TRIP' ? 'On Trip' : 'Available'}
                      </span>
                    )}
                  </div>
                  {driver && (
                    <div className="pt-2 border-t border-navy-100 text-xs text-navy-600 space-y-1">
                      {driver.phone && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Phone:</span>
                          <span className="font-medium text-navy-800">{driver.phone}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-navy-500">Base City:</span>
                        <span className="font-medium text-navy-800">{driver.baseCity || 'Hub'}</span>
                      </div>
                      {driver.rating && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Rating:</span>
                          <span className="font-medium text-navy-800">{driver.rating} ⭐</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-navy-50/50 border border-navy-100 rounded-lg text-xs text-navy-400 italic">
                  No linked driver identifier.
                </div>
              )}

              {/* Related Vehicle */}
              {vehicle || activity.vehicleId ? (
                <div className="p-3.5 bg-white border border-navy-200 rounded-xl shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-md bg-accent-50 text-accent flex items-center justify-center">
                        <Truck size={14} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-navy-900">
                          {vehicle?.regNumber || vehicle?.registrationNumber || activity.vehicleId}
                        </span>
                        <span className="text-[11px] text-navy-500 ml-2">
                          ({vehicle?.id || activity.vehicleId})
                        </span>
                      </div>
                    </div>
                    {vehicle?.fuelLevel !== undefined && vehicle?.fuelLevel !== null && (
                      <span className="text-xs text-navy-600 font-medium">
                        Fuel: {vehicle.fuelLevel}%
                      </span>
                    )}
                  </div>
                  {vehicle && (
                    <div className="pt-2 border-t border-navy-100 text-xs text-navy-600 space-y-1">
                      {vehicle.type && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Vehicle Type:</span>
                          <span className="font-medium text-navy-800">{vehicle.type}</span>
                        </div>
                      )}
                      {vehicle.capacity && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Capacity:</span>
                          <span className="font-medium text-navy-800">{vehicle.capacity}</span>
                        </div>
                      )}
                      {vehicle.status && (
                        <div className="flex justify-between">
                          <span className="text-navy-500">Current Status:</span>
                          <span className="font-medium text-navy-800">{vehicle.status}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-navy-50/50 border border-navy-100 rounded-lg text-xs text-navy-400 italic">
                  No linked vehicle identifier.
                </div>
              )}
            </div>
          </div>

          {/* Raw JSON Payload */}
          <div>
            <h3 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-2">Audit Event Record</h3>
            <pre className="p-3 bg-navy-900 text-navy-200 rounded-lg text-[11px] font-mono overflow-x-auto">
              {JSON.stringify(activity, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </>
  );
}
