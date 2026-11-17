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
  Eye,
} from 'lucide-react';
import {
  timeAgo,
  formatTimestamp,
  formatActivityType,
  getActivityActor,
  getActivityVariant,
} from '../../utils/helpers';
import DataTable from '../ui/DataTable';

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
 * Tabular representation of activity events.
 */
export default function ActivityTable({ activities, onSelectActivity }) {
  const columns = [
    {
      key: 'id',
      label: 'Event ID',
      render: row => (
        <span className="font-mono text-xs font-bold text-navy-900">{row.id}</span>
      ),
    },
    {
      key: 'type',
      label: 'Category',
      render: row => {
        const Icon = iconMap[row.type] || Activity;
        const variant = getActivityVariant(row.type);
        const badgeClass = variantBadgeClasses[variant] || 'badge-neutral';
        return (
          <span className={`badge ${badgeClass} inline-flex items-center gap-1`}>
            <Icon size={12} />
            {formatActivityType(row.type)}
          </span>
        );
      },
    },
    {
      key: 'message',
      label: 'Description',
      render: row => (
        <span className="text-xs font-medium text-navy-800 line-clamp-2 max-w-md">
          {row.message}
        </span>
      ),
    },
    {
      key: 'entities',
      label: 'Related Entities',
      render: row => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.shipmentId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-accent-50 text-accent font-mono text-[11px] font-semibold">
              <Package size={11} />
              {row.shipmentId}
            </span>
          )}
          {row.driverId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-status-good-bg text-status-good font-mono text-[11px] font-medium">
              <User size={11} />
              {row.driverId}
            </span>
          )}
          {row.vehicleId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-navy-100 text-navy-700 font-mono text-[11px] font-medium">
              <Truck size={11} />
              {row.vehicleId}
            </span>
          )}
          {!row.shipmentId && !row.driverId && !row.vehicleId && (
            <span className="text-xs text-navy-400 italic">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'actor',
      label: 'Source / Actor',
      render: row => (
        <span className="text-xs text-navy-600 bg-navy-50 px-2 py-0.5 rounded border border-navy-100">
          {getActivityActor(row)}
        </span>
      ),
    },
    {
      key: 'timestamp',
      label: 'Timestamp',
      render: row => (
        <div className="text-xs">
          <p className="font-medium text-navy-800">{timeAgo(row.timestamp)}</p>
          <p className="text-[11px] text-navy-400 mt-0.5">{formatTimestamp(row.timestamp)}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: row => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelectActivity(row);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-navy-700 bg-navy-50 hover:bg-navy-100 border border-navy-200 rounded-md transition"
          aria-label={`View details for ${row.id}`}
        >
          <Eye size={12} />
          Details
        </button>
      ),
    },
  ];

  return (
    <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
      <DataTable
        columns={columns}
        data={activities}
        onRowClick={onSelectActivity}
        emptyMessage="No activity events found."
      />
    </div>
  );
}
