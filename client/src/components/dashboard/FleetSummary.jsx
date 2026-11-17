/**
 * Fleet availability summary with progress bars.
 * Renders live PostgreSQL aggregate metrics passed via fleetData prop.
 */
export default function FleetSummary({ fleetData = null }) {
  const fleet = fleetData || {
    inTransitVehicles: 0,
    availableVehicles: 0,
    maintenanceVehicles: 0,
    total: 0,
    availableDrivers: 0,
    totalDrivers: 0,
  };

  const totalDrivers = fleet.totalDrivers ?? 0;
  const totalVehicles = fleet.total ?? fleet.totalVehicles ?? 0;

  const bars = [
    { label: 'In Transit', value: fleet.inTransitVehicles || 0, total: totalVehicles, color: 'bg-accent' },
    { label: 'Available', value: fleet.availableVehicles || 0, total: totalVehicles, color: 'bg-status-good' },
    { label: 'Needs Attention', value: fleet.maintenanceVehicles || 0, total: totalVehicles, color: 'bg-status-warning' },
  ];

  return (
    <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-navy-900">Fleet Availability</h3>
        {fleetData && (
          <span className="text-[11px] font-semibold text-accent bg-accent-50 px-2 py-0.5 rounded-full border border-accent/20">
            Live Fleet
          </span>
        )}
      </div>
      <div className="space-y-4">
        {bars.map(b => {
          const pct = b.total ? Math.round((b.value / b.total) * 100) : 0;
          return (
            <div key={b.label}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm text-navy-700">{b.label}</span>
                <span className="text-sm font-semibold text-navy-900">{b.value} / {b.total}</span>
              </div>
              <div className="progress-bar">
                <div
                  className={`progress-bar-fill ${b.color}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 pt-4 border-t border-navy-100 flex items-center justify-between text-sm">
        <span className="text-navy-600">Available Drivers</span>
        <span className="font-semibold text-navy-900">{fleet.availableDrivers || 0} / {totalDrivers}</span>
      </div>
    </div>
  );
}
