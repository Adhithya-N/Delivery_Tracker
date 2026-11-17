import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Send,
  Clock,
  CheckCircle2,
  Users,
  Truck,
  AlertTriangle,
  Plus,
  ShieldCheck,
  UserCheck,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { timeAgo } from '../utils/helpers';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import StatusBadge from '../components/ui/StatusBadge';
import PriorityBadge from '../components/ui/PriorityBadge';
import DataTable from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import DispatchModal from '../components/dispatch/DispatchModal';
import { getShipments } from '../services/shipmentApi';
import { getDrivers } from '../services/driverApi';
import { getVehicles } from '../services/vehicleApi';
import { getDashboardSummary } from '../services/dashboardApi';
import { getActivities } from '../services/activityApi';
import {
  adaptShipment,
  adaptDriver,
  adaptVehicle,
  adaptDashboardSummary,
  adaptActivity,
} from '../services/apiAdapters';

/**
 * Dispatch Management Page Component
 * Connects directly to PostgreSQL backend and transactional dispatch engine.
 * Completely decoupled from mock DataContext state.
 */
export default function DispatchPage() {
  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedShipmentId, setSelectedShipmentId] = useState('');

  // Live Data States
  const [awaitingShipments, setAwaitingShipments] = useState([]);
  const [availableDrivers, setAvailableDrivers] = useState([]);
  const [availableVehicles, setAvailableVehicles] = useState([]);
  const [dispatchActivities, setDispatchActivities] = useState([]);
  const [kpis, setKpis] = useState({
    awaitingDispatch: 0,
    activeAssignments: 0,
    availableDrivers: 0,
    availableVehicles: 0,
    totalDrivers: 0,
    totalVehicles: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);

  // Monotonic sequence ref to prevent stale async responses
  const requestIdRef = useRef(0);

  // Fetch all dispatch operational datasets concurrently
  const fetchDispatchData = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setError(null);

      const [shipmentsRes, driversRes, vehiclesRes, summaryRes, activityRes] = await Promise.all([
        getShipments({ status: 'CREATED', limit: 50 }),
        getDrivers({ status: 'AVAILABLE', limit: 50 }),
        getVehicles({ status: 'AVAILABLE', limit: 50 }),
        getDashboardSummary(),
        getActivities({ type: 'DRIVER_ASSIGNED', limit: 5 }),
      ]);

      // Discard stale out-of-order responses
      if (currentRequestId !== requestIdRef.current) return;

      if (shipmentsRes?.data) {
        // Filter strictly for unassigned CREATED shipments
        const eligible = shipmentsRes.data
          .filter(s => (!s.driverId && !s.vehicleId) || s.status === 'CREATED')
          .map(adaptShipment);
        setAwaitingShipments(eligible);
      }
      if (driversRes?.data) {
        setAvailableDrivers(driversRes.data.map(adaptDriver));
      }
      if (vehiclesRes?.data) {
        setAvailableVehicles(vehiclesRes.data.map(adaptVehicle));
      }
      if (summaryRes?.data) {
        const adaptedSummary = adaptDashboardSummary(summaryRes.data);
        const d = adaptedSummary.dispatch || {};
        const f = adaptedSummary.fleet || {};
        setKpis({
          awaitingDispatch: d.awaitingDispatch || 0,
          activeAssignments: d.activeAssignments || 0,
          availableDrivers: f.availableDrivers || 0,
          availableVehicles: f.availableVehicles || 0,
          totalDrivers: f.totalDrivers || 0,
          totalVehicles: f.totalVehicles || 0,
        });
      }
      if (activityRes?.data) {
        setDispatchActivities(activityRes.data.map(adaptActivity));
      }
    } catch (err) {
      if (currentRequestId === requestIdRef.current) {
        setError(err.message || 'Failed to synchronize dispatch state with backend.');
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchDispatchData();
  }, [fetchDispatchData]);

  function handleOpenDispatch(shipmentId = '') {
    setSelectedShipmentId(shipmentId);
    setModalOpen(true);
  }

  function handleAssignmentSuccess(assignedData, message) {
    setSuccessBanner(message);
    fetchDispatchData(); // Invalidate & refresh candidate pools immediately from PostgreSQL
    setTimeout(() => setSuccessBanner(null), 6000);
  }

  function handleAssignmentError() {
    // Refresh candidate pools on failed assignment so stale availability is not displayed
    fetchDispatchData();
  }

  // Table columns for Awaiting Shipments
  const columns = [
    {
      key: 'id',
      label: 'Shipment ID',
      render: row => (
        <span className="font-mono text-xs font-bold text-navy-900">
          {row.trackingNumber || row.id}
        </span>
      ),
    },
    {
      key: 'route',
      label: 'Route',
      render: row => (
        <div className="flex items-center gap-1.5 text-navy-800 text-xs">
          <span className="font-semibold">{row.origin}</span>
          <span className="text-navy-400">&rarr;</span>
          <span className="font-semibold">{row.destination}</span>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: row => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'status',
      label: 'Status',
      render: row => <StatusBadge status={row.status} />,
    },
    {
      key: 'weight',
      label: 'Cargo Weight',
      render: row => <span className="text-navy-700 text-xs font-medium">{row.weight || 'Standard'}</span>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: row => <span className="text-navy-500 text-xs">{timeAgo(row.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      render: row => (
        <button
          onClick={() => handleOpenDispatch(row.backendId || row.id)}
          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-accent hover:bg-accent-dark rounded-md transition shadow-xs"
        >
          <Send size={12} />
          Dispatch
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Dispatch Management"
        subtitle="Coordinate shipment routes, driver assignments, and fleet dispatching via PostgreSQL transactional engine."
      >
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-full shadow-xs">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>Live Backend &middot; PostgreSQL</span>
          </div>

          <button
            onClick={() => handleOpenDispatch('')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-accent text-white text-xs font-semibold rounded-lg hover:bg-accent-dark transition shadow-xs"
          >
            <Plus size={15} />
            <span>New Dispatch Assignment</span>
          </button>
        </div>
      </PageHeader>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="mb-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0" />
            <span className="font-medium">{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-600 hover:text-emerald-900 text-xs font-semibold px-2 py-0.5 rounded"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error Notification Banner */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-status-danger flex-shrink-0" />
            <span>
              <strong>Dispatch Synchronization Error:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchDispatchData}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards (Derived from PostgreSQL database) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Clock}
          label="Awaiting Dispatch"
          value={kpis.awaitingDispatch}
          variant="warning"
          subtitle="Unassigned created shipments"
        />
        <MetricCard
          icon={CheckCircle2}
          label="Active Assignments"
          value={kpis.activeAssignments}
          variant="default"
          subtitle="In transit & assigned routes"
        />
        <MetricCard
          icon={Users}
          label="Available Drivers"
          value={kpis.availableDrivers}
          variant="good"
          subtitle={`of ${kpis.totalDrivers} registered drivers`}
        />
        <MetricCard
          icon={Truck}
          label="Available Vehicles"
          value={kpis.availableVehicles}
          variant="good"
          subtitle={`of ${kpis.totalVehicles} registered units`}
        />
      </div>

      {/* Main Workspace Layout */}
      {loading ? (
        <div className="bg-white border border-navy-200 rounded-xl p-12 text-center shadow-[var(--shadow-card)]">
          <RefreshCw size={28} className="animate-spin text-accent mx-auto mb-3" />
          <p className="text-sm font-semibold text-navy-800">Synchronizing live dispatch pool from PostgreSQL...</p>
          <p className="text-xs text-navy-400 mt-1">Retrieving eligible shipments, available drivers, and fleet units</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Section A: Shipments Awaiting Dispatch */}
          <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
            <div className="p-4 border-b border-navy-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-status-warning" />
                <h3 className="text-base font-semibold text-navy-900">Shipments Awaiting Dispatch</h3>
                <span className="text-xs text-navy-500 font-medium">({awaitingShipments.length} pending in DB)</span>
              </div>
              <span className="text-xs text-navy-500 hidden sm:inline">Requires driver & vehicle pairing</span>
            </div>

            {awaitingShipments.length > 0 ? (
              <DataTable columns={columns} data={awaitingShipments} />
            ) : (
              <div className="p-8">
                <EmptyState
                  title="All shipments dispatched!"
                  message="There are currently no created shipments waiting for driver or vehicle assignment in PostgreSQL."
                />
              </div>
            )}
          </div>

          {/* Section B: Available Resources Split Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Available Drivers */}
            <div className="bg-white border border-navy-200 rounded-xl p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex items-center justify-between border-b border-navy-100 pb-3">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-status-good" />
                  <h3 className="text-base font-semibold text-navy-900">Available Drivers</h3>
                </div>
                <span className="text-xs font-semibold text-status-good bg-status-good-bg px-2.5 py-0.5 rounded-full">
                  {availableDrivers.length} Ready
                </span>
              </div>

              {availableDrivers.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availableDrivers.map(d => (
                    <div key={d.backendId || d.id} className="p-3 bg-navy-50/80 border border-navy-100 rounded-lg space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-navy-900">{d.name}</span>
                        <span className="font-mono text-[10px] text-navy-500">
                          {d.backendId ? d.backendId.slice(0, 8) + '...' : d.id}
                        </span>
                      </div>
                      <p className="text-navy-500 text-[11px]">
                        Base: {d.baseCity || 'Hub'} &middot; Rating: {d.rating} ⭐
                      </p>
                      <p className="text-status-good font-semibold text-[11px] pt-1 border-t border-navy-200/60">
                        Status: Available for route
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-navy-500 italic p-4 text-center">
                  No drivers in AVAILABLE status are currently ready for assignment.
                </p>
              )}
            </div>

            {/* Available Vehicles */}
            <div className="bg-white border border-navy-200 rounded-xl p-5 shadow-[var(--shadow-card)] space-y-4">
              <div className="flex items-center justify-between border-b border-navy-100 pb-3">
                <div className="flex items-center gap-2">
                  <Truck size={18} className="text-status-good" />
                  <h3 className="text-base font-semibold text-navy-900">Available Fleet Vehicles</h3>
                </div>
                <span className="text-xs font-semibold text-status-good bg-status-good-bg px-2.5 py-0.5 rounded-full">
                  {availableVehicles.length} Ready
                </span>
              </div>

              {availableVehicles.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availableVehicles.map(v => (
                    <div key={v.backendId || v.id} className="p-3 bg-navy-50/80 border border-navy-100 rounded-lg space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-navy-900 font-mono">{v.regNumber || v.registrationNumber}</span>
                        <span className="font-mono text-[10px] text-navy-500">
                          {v.backendId ? v.backendId.slice(0, 8) + '...' : v.id}
                        </span>
                      </div>
                      <p className="text-navy-500 text-[11px]">
                        Type: {v.type} &middot; Cap: {v.capacity || 'Standard'}
                      </p>
                      <p className="text-status-good font-semibold text-[11px] pt-1 border-t border-navy-200/60">
                        Fuel: {v.fuelLevel}% &middot; Ready
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-navy-500 italic p-4 text-center">
                  No fleet vehicles in AVAILABLE status are currently ready for assignment.
                </p>
              )}
            </div>
          </div>

          {/* Section C: Live Dispatch Activity Log */}
          <div className="bg-white border border-navy-200 rounded-xl p-5 shadow-[var(--shadow-card)] space-y-4">
            <div className="flex items-center justify-between border-b border-navy-100 pb-3">
              <h3 className="text-base font-semibold text-navy-900 flex items-center gap-2">
                <Activity size={18} className="text-accent" /> Live Dispatch Assignment Log
              </h3>
              <span className="text-xs text-navy-500">Authoritative audit events from PostgreSQL</span>
            </div>

            {dispatchActivities.length > 0 ? (
              <div className="space-y-2">
                {dispatchActivities.map(act => (
                  <div
                    key={act.id}
                    className="p-3 bg-navy-50/60 border border-navy-100 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-accent/10 text-accent flex items-center justify-center flex-shrink-0">
                        <UserCheck size={14} />
                      </div>
                      <div>
                        <p className="font-medium text-navy-900">{act.message || act.description}</p>
                        <div className="flex items-center gap-2 text-[11px] text-navy-400 mt-0.5">
                          <span>{timeAgo(act.timestamp || act.createdAt)}</span>
                          {act.actor && <span>&middot; by {act.actor}</span>}
                        </div>
                      </div>
                    </div>
                    {act.shipmentId && (
                      <span className="badge badge-accent font-mono text-[11px]">{act.shipmentId}</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-navy-500 italic p-4 text-center">No dispatch events recorded yet.</p>
            )}
          </div>
        </div>
      )}

      {/* Transactional Dispatch Modal */}
      <DispatchModal
        open={modalOpen}
        initialShipmentId={selectedShipmentId}
        onClose={() => {
          setModalOpen(false);
          setSelectedShipmentId('');
        }}
        onSuccess={handleAssignmentSuccess}
        onError={handleAssignmentError}
        eligibleShipments={awaitingShipments}
        availableDrivers={availableDrivers}
        availableVehicles={availableVehicles}
      />
    </>
  );
}
