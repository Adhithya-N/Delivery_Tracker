/**
 * KPI metric card with icon, label, and value.
 */
export default function MetricCard({ icon: Icon, label, value, subtitle, variant = 'default' }) {
  const colorMap = {
    default: 'text-accent',
    good:    'text-status-good',
    warning: 'text-status-warning',
    danger:  'text-status-danger',
  };
  const bgMap = {
    default: 'bg-accent-50',
    good:    'bg-status-good-bg',
    warning: 'bg-status-warning-bg',
    danger:  'bg-status-danger-bg',
  };

  return (
    <div className="metric-card">
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-lg ${bgMap[variant]} flex items-center justify-center`}>
          <Icon size={20} className={colorMap[variant]} />
        </div>
        <span className="text-sm font-medium text-navy-600">{label}</span>
      </div>
      <p className="text-3xl font-bold text-navy-900">{value}</p>
      {subtitle && <p className="text-xs text-navy-500 mt-1">{subtitle}</p>}
    </div>
  );
}
