import { timeAgo, getActivityVariant } from '../../utils/helpers';
import { PackagePlus, RefreshCw, UserCheck, CheckCircle, AlertTriangle, Activity } from 'lucide-react';

const iconMap = {
  shipment_created:   PackagePlus,
  status_change:      RefreshCw,
  driver_assigned:    UserCheck,
  delivery_completed: CheckCircle,
  vehicle_alert:      AlertTriangle,
  system_notice:      Activity,
};

const variantColors = {
  good:    'bg-status-good-bg text-status-good',
  warning: 'bg-status-warning-bg text-status-warning',
  danger:  'bg-status-danger-bg text-status-danger',
  accent:  'bg-accent-50 text-accent',
  neutral: 'bg-navy-100 text-navy-500',
};

/**
 * Recent activity feed showing latest events.
 * Accepts live activities array from PostgreSQL summary.
 */
export default function ActivityFeed({ activities = null }) {
  const rawList = Array.isArray(activities) ? activities : [];
  const recent = [...rawList]
    .sort((a, b) => new Date(b.timestamp || b.createdAt) - new Date(a.timestamp || a.createdAt))
    .slice(0, 8);

  return (
    <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-navy-900">Recent Activity</h3>
        {activities && (
          <span className="text-[11px] font-semibold text-accent bg-accent-50 px-2 py-0.5 rounded-full border border-accent/20">
            Live Feed
          </span>
        )}
      </div>
      <div className="space-y-1">
        {recent.length === 0 ? (
          <p className="text-xs text-navy-400 py-4 text-center">No recent activity recorded.</p>
        ) : (
          recent.map(a => {
            const normalizedType = a.type ? String(a.type).toLowerCase() : 'system_notice';
            const Icon = iconMap[normalizedType] || Activity;
            const variant = getActivityVariant(normalizedType);
            const colors = variantColors[variant] || variantColors.neutral;
            const message = a.message || a.description;
            const time = a.timestamp || a.createdAt;

            return (
              <div key={a.id} className="flex items-start gap-3 py-2.5 border-b border-navy-50 last:border-0">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${colors}`}>
                  <Icon size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-navy-700 leading-snug">{message}</p>
                  <p className="text-xs text-navy-400 mt-0.5">{timeAgo(time)}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
