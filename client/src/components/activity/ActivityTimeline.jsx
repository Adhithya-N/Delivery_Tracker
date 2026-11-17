import {
  PackagePlus,
  RefreshCw,
  UserCheck,
  CheckCircle,
  AlertTriangle,
  Activity,
  Package,
  User,
  Truck,
  ChevronRight,
  Clock,
} from 'lucide-react';
import {
  timeAgo,
  formatTimestamp,
  formatActivityType,
  getActivityActor,
  getActivityVariant,
} from '../../utils/helpers';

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

const variantIconClasses = {
  good:    'bg-status-good-bg text-status-good ring-status-good/30',
  warning: 'bg-status-warning-bg text-status-warning ring-status-warning/30',
  danger:  'bg-status-danger-bg text-status-danger ring-status-danger/30',
  accent:  'bg-accent-50 text-accent ring-accent/30',
  neutral: 'bg-navy-100 text-navy-600 ring-navy-300',
};

/**
 * Activity timeline displaying chronological operational events.
 */
export default function ActivityTimeline({ activities, onSelectActivity }) {
  if (!activities || activities.length === 0) return null;

  return (
    <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-navy-200">
      {activities.map((item) => {
        const Icon = iconMap[item.type] || Activity;
        const variant = getActivityVariant(item.type);
        const iconClasses = variantIconClasses[variant] || variantIconClasses.neutral;
        const badgeClass = variantBadgeClasses[variant] || 'badge-neutral';
        const typeLabel = formatActivityType(item.type);
        const actor = getActivityActor(item);

        return (
          <div
            key={item.id}
            onClick={() => onSelectActivity(item)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectActivity(item);
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`View details for event ${item.id}: ${item.message}`}
            className="group relative bg-white border border-navy-200 rounded-xl p-4 sm:p-5 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] hover:border-navy-300 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {/* Timeline node icon */}
            <div
              className={`absolute -left-[30px] sm:-left-[38px] top-4 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center ring-4 ring-white shadow-xs ${iconClasses}`}
            >
              <Icon size={14} className="flex-shrink-0" />
            </div>

            {/* Event Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-navy-800">{item.id}</span>
                <span className={`badge ${badgeClass}`}>{typeLabel}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-navy-400">
                <Clock size={12} />
                <span className="font-medium text-navy-600">{timeAgo(item.timestamp)}</span>
                <span className="hidden sm:inline text-navy-300">&bull;</span>
                <span className="hidden sm:inline text-navy-500">{formatTimestamp(item.timestamp)}</span>
              </div>
            </div>

            {/* Event Description */}
            <p className="text-sm font-semibold text-navy-900 group-hover:text-accent transition-colors mb-3">
              {item.message}
            </p>

            {/* Metadata Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-navy-100 text-xs">
              {item.shipmentId && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-accent-50 text-accent font-medium font-mono text-[11px]">
                  <Package size={12} />
                  {item.shipmentId}
                </span>
              )}

              {item.driverId && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-status-good-bg text-status-good font-medium text-[11px]">
                  <User size={12} />
                  {item.driverId}
                </span>
              )}

              {item.vehicleId && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-navy-100 text-navy-700 font-medium text-[11px]">
                  <Truck size={12} />
                  {item.vehicleId}
                </span>
              )}

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-navy-500 bg-navy-50">
                Actor: {actor}
              </span>

              <div className="ml-auto hidden sm:flex items-center gap-1 text-[11px] font-semibold text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                <span>View Details</span>
                <ChevronRight size={13} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
