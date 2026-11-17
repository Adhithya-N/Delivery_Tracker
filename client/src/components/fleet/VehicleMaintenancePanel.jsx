import { useState, useEffect } from 'react';
import { Wrench, AlertTriangle, CheckCircle, ShieldCheck, Calendar, FileText, Loader2 } from 'lucide-react';
import { timeAgo } from '../../utils/helpers';
import { getVehicles } from '../../services/vehicleApi';
import { adaptVehicle } from '../../services/apiAdapters';

/**
 * Maintenance Management Read-Only Section
 * Displays service schedules, vehicles requiring maintenance, and operational logs.
 * Receives vehicles as props from VehiclesPage or fetches live vehicles via GET /api/vehicles.
 */
export default function VehicleMaintenancePanel({ vehicles: propVehicles, onSelectVehicle }) {
  const [internalVehicles, setInternalVehicles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // If parent page provides vehicles, reuse them to avoid redundant network round-trips
  const isControlled = Array.isArray(propVehicles);

  useEffect(() => {
    if (isControlled) return;

    let isMounted = true;
    async function fetchFleet() {
      try {
        setLoading(true);
        setError(null);
        const res = await getVehicles({ limit: 50 });
        if (isMounted && res?.data && Array.isArray(res.data)) {
          setInternalVehicles(res.data.map(adaptVehicle));
        }
      } catch (err) {
        if (isMounted) setError(err.message || 'Failed to load maintenance records.');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchFleet();
    return () => {
      isMounted = false;
    };
  }, [isControlled]);

  const vehiclesList = isControlled ? propVehicles : internalVehicles;

  const maintenanceVehicles = vehiclesList.filter(
    v => v.status === 'maintenance' || v.rawStatus === 'MAINTENANCE'
  );
  const healthyVehicles = vehiclesList.filter(
    v => v.status !== 'maintenance' && v.rawStatus !== 'MAINTENANCE'
  );

  return (
    <div className="bg-white border border-navy-200 rounded-xl p-5 shadow-[var(--shadow-card)] space-y-5">
      {/* Header with Live Status Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-navy-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-navy-900 flex items-center gap-2">
            <Wrench size={18} className="text-status-warning" /> Maintenance & Service Records
          </h3>
          <p className="text-xs text-navy-500">Live vehicle fleet health logs and service records from PostgreSQL</p>
        </div>
        <div className="bg-navy-50 border border-navy-200 px-3 py-1 rounded-md text-[11px] font-medium text-navy-600 flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-status-good" />
          <span>Live Fleet &middot; Read-only</span>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-xs text-navy-500 gap-2">
          <Loader2 size={16} className="animate-spin text-accent" />
          <span>Loading vehicle maintenance records...</span>
        </div>
      ) : error ? (
        <div className="bg-status-danger-bg/50 border border-status-danger/20 rounded-xl p-4 text-xs text-status-danger">
          {error}
        </div>
      ) : (
        <>
          {/* Critical Maintenance Alert Box */}
          {maintenanceVehicles.length > 0 ? (
            <div className="bg-status-warning-bg/70 border border-status-warning/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-status-warning font-semibold text-xs uppercase tracking-wider">
                  <AlertTriangle size={16} />
                  <span>Vehicles Currently In Repair / Maintenance ({maintenanceVehicles.length})</span>
                </div>
                <span className="text-[11px] bg-status-warning text-white px-2 py-0.5 rounded font-bold">Action Required</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {maintenanceVehicles.map(v => (
                  <div
                    key={v.id || v.regNumber}
                    onClick={() => onSelectVehicle && onSelectVehicle(v)}
                    className="bg-white border border-navy-200/80 rounded-lg p-3 cursor-pointer hover:border-status-warning transition shadow-sm space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-navy-900">
                        {v.regNumber || v.registrationNumber} {v.id ? `(${v.id})` : ''}
                      </span>
                      <span className="text-xs font-medium text-navy-500">{v.type}</span>
                    </div>
                    <p className="text-xs text-navy-700 font-medium line-clamp-2">
                      <FileText size={12} className="inline mr-1 text-navy-400" />
                      {v.notes || 'No maintenance notes recorded.'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-navy-400 pt-1 border-t border-navy-100">
                      <span>
                        Last Service: {v.lastServiceDate ? timeAgo(v.lastServiceDate) : 'Not recorded'}
                      </span>
                      <span className="text-status-warning font-semibold">View details &rarr;</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-status-good-bg/60 border border-status-good/20 rounded-xl p-4 flex items-center gap-3">
              <CheckCircle size={20} className="text-status-good" />
              <p className="text-xs text-navy-800 font-medium">All vehicles are currently operational with no active maintenance flags.</p>
            </div>
          )}

          {/* Fleet Service Logs */}
          <div>
            <h4 className="text-xs font-semibold text-navy-500 uppercase tracking-wider mb-3">
              Service Schedules & Health Summary
            </h4>
            {healthyVehicles.length === 0 ? (
              <p className="text-xs text-navy-400 italic">No operational vehicles found.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {healthyVehicles.slice(0, 6).map(v => (
                  <div
                    key={v.id || v.regNumber}
                    onClick={() => onSelectVehicle && onSelectVehicle(v)}
                    className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg hover:bg-navy-100/50 cursor-pointer transition space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-navy-900">{v.regNumber || v.registrationNumber}</span>
                      {v.id && (
                        <span className="text-[10px] font-mono text-navy-500 bg-white px-1.5 py-0.5 rounded border border-navy-200">
                          {v.id}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-navy-500 flex items-center gap-1">
                      <Calendar size={11} /> Service: {v.lastServiceDate ? timeAgo(v.lastServiceDate) : 'Not recorded'}
                    </p>
                    <p className="text-[11px] text-navy-600 truncate">{v.notes || 'Routine operation'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
