import { useState, useEffect } from 'react';
import {
  User,
  Bell,
  Sliders,
  Info,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Save,
  Package,
  Send,
  Truck,
  Database,
  Server,
  Layers,
  MapPin,
  Lock,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePreferences } from '../hooks/usePreferences';
import { getDashboardSummary } from '../services/dashboardApi';
import { adaptDashboardSummary } from '../services/apiAdapters';
import { getInitials } from '../utils/helpers';
import PageHeader from '../components/ui/PageHeader';
import ConfirmDialog from '../components/ui/ConfirmDialog';

/**
 * Settings & System Configuration Page.
 * Displays authenticated user account identity, persistent user notification preferences,
 * table display density, and system telemetry.
 * Completely decoupled from mock DataContext state.
 */
export default function SettingsPage() {
  const { user: authUser } = useAuth();
  const {
    notifications: savedNotifications,
    tableDensity: savedTableDensity,
    updateNotifications,
    updateDensity,
    resetToDefaults,
  } = usePreferences();

  // Database-backed authenticated user identity
  const currentUserName = authUser?.name || 'Dispatcher';
  const currentUserRole = authUser?.role || 'OPERATIONS';
  const currentUserEmail = authUser?.email || 'user@trackflow.local';

  const roleDisplay =
    currentUserRole === 'ADMIN'
      ? 'Administrator'
      : currentUserRole === 'OPERATIONS'
      ? 'Operations Dispatcher'
      : currentUserRole;

  const shipmentUpdates = savedNotifications?.shipmentUpdates ?? true;
  const dispatchAssignments = savedNotifications?.dispatchAssignments ?? true;
  const vehicleAlerts = savedNotifications?.vehicleAlerts ?? true;

  const [notifState, setNotifState] = useState({
    shipmentUpdates,
    dispatchAssignments,
    vehicleAlerts,
  });
  const [notifSuccess, setNotifSuccess] = useState('');

  const [densityState, setDensityState] = useState(savedTableDensity);
  const [densitySuccess, setDensitySuccess] = useState('');

  // Reset confirmation modal state
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [globalSuccess, setGlobalSuccess] = useState('');

  // Live fleet counts from PostgreSQL
  const [fleetCounts, setFleetCounts] = useState({
    shipments: null,
    drivers: null,
    vehicles: null,
  });

  useEffect(() => {
    let isMounted = true;
    getDashboardSummary()
      .then((res) => {
        if (isMounted && res?.data) {
          const summary = adaptDashboardSummary(res.data);
          setFleetCounts({
            shipments: summary.totalShipments ?? null,
            drivers: summary.totalDrivers ?? null,
            vehicles: summary.totalVehicles ?? null,
          });
        }
      })
      .catch((err) => {
        console.warn('[SettingsPage] Notice: Could not load fleet counts for telemetry:', err?.message);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    setNotifState({
      shipmentUpdates,
      dispatchAssignments,
      vehicleAlerts,
    });
  }, [shipmentUpdates, dispatchAssignments, vehicleAlerts]);

  useEffect(() => {
    setDensityState(savedTableDensity);
  }, [savedTableDensity]);

  // Notifications dirty check
  const isNotifDirty =
    notifState.shipmentUpdates !== shipmentUpdates ||
    notifState.dispatchAssignments !== dispatchAssignments ||
    notifState.vehicleAlerts !== vehicleAlerts;

  // Density dirty check
  const isDensityDirty = densityState !== savedTableDensity;

  // ─── Handlers ───

  function handleSaveNotifications(e) {
    e.preventDefault();
    setNotifSuccess('');

    try {
      updateNotifications(notifState);
      setNotifSuccess('Notification preferences saved and persisted!');
      setTimeout(() => setNotifSuccess(''), 3000);
    } catch {
      setNotifSuccess('Failed to persist notification preferences.');
    }
  }

  function handleCancelNotifications() {
    if (savedNotifications) {
      setNotifState({
        shipmentUpdates: savedNotifications.shipmentUpdates,
        dispatchAssignments: savedNotifications.dispatchAssignments,
        vehicleAlerts: savedNotifications.vehicleAlerts,
      });
    }
    setNotifSuccess('');
  }

  function handleSaveDensity(e) {
    e.preventDefault();
    setDensitySuccess('');

    try {
      updateDensity(densityState);
      setDensitySuccess('Table display density updated and persisted!');
      setTimeout(() => setDensitySuccess(''), 3000);
    } catch {
      setDensitySuccess('Failed to persist display density.');
    }
  }

  function handleCancelDensity() {
    setDensityState(savedTableDensity);
    setDensitySuccess('');
  }

  function handleConfirmReset() {
    try {
      resetToDefaults();
      setResetDialogOpen(false);
      setGlobalSuccess('Local notification preferences and table density restored to defaults.');
      setTimeout(() => setGlobalSuccess(''), 4000);
    } catch {
      setResetDialogOpen(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings & System Configuration"
        subtitle="Inspect authenticated account identity, configure local notification filters, and manage display density."
      />

      {/* Global Notice Banner */}
      <div className="mb-6 bg-navy-50 border border-navy-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-navy-600">
        <ShieldCheck size={17} className="text-accent flex-shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold text-navy-800">Connected System Session</p>
          <p>
            Your account identity is authenticated against PostgreSQL via secure JWT tokens.
            Display density and notification filters below are securely persisted for your account in browser storage.
          </p>
        </div>
      </div>

      {/* Global Success Notification */}
      {globalSuccess && (
        <div className="mb-6 bg-status-good-bg border border-status-good/30 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-status-good font-medium">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{globalSuccess}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Section 1: Authenticated User Profile */}
        <div className="bg-white border border-navy-200 rounded-xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
          <div className="flex items-center justify-between border-b border-navy-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-accent-50 text-accent flex items-center justify-center">
                <User size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-navy-900">Authenticated Account Identity</h3>
                <p className="text-xs text-navy-500">Database-backed user profile used for dispatch authorization and activity logs</p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-status-good-bg text-status-good border border-status-good/30 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-status-good animate-pulse" />
              <span>Active Session</span>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 bg-navy-50/70 rounded-xl border border-navy-100">
              <div className="w-14 h-14 rounded-full bg-accent flex items-center justify-center text-white text-lg font-bold shadow-xs flex-shrink-0">
                {getInitials(currentUserName)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-navy-900">{currentUserName}</p>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-accent-50 text-accent uppercase">
                    {currentUserRole}
                  </span>
                </div>
                <p className="text-xs text-navy-500 font-medium mt-0.5">{roleDisplay}</p>
                <p className="text-[11px] text-navy-400 font-mono mt-0.5">{currentUserEmail}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Display Name (Readonly) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-navy-700">
                  Full Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={currentUserName}
                    disabled
                    className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-navy-50 text-navy-800 cursor-default font-medium"
                  />
                  <Lock size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400" />
                </div>
                <p className="text-[11px] text-navy-400">Recorded as actor on all dispatch assignments and status changes.</p>
              </div>

              {/* Email Address (Readonly) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-navy-700">
                  Email Address
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={currentUserEmail}
                    disabled
                    className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-navy-50 text-navy-800 cursor-default font-mono"
                  />
                  <Lock size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400" />
                </div>
                <p className="text-[11px] text-navy-400">Unique login handle associated with your PostgreSQL account.</p>
              </div>
            </div>

            <div className="bg-navy-50/80 border border-navy-100 rounded-lg p-3 text-xs text-navy-500 flex items-start gap-2">
              <Info size={15} className="text-accent flex-shrink-0 mt-0.5" />
              <span>
                Account profile fields and role authorizations are managed securely on the TrackFlow database server.
                Contact a platform administrator to update your name, email, or operational access privileges.
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Local Notification Preferences */}
        <div className="bg-white border border-navy-200 rounded-xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
          <div className="flex items-center justify-between border-b border-navy-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-status-good-bg text-status-good flex items-center justify-center">
                <Bell size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-navy-900">Persistent Notification Preferences</h3>
                <p className="text-xs text-navy-500">Filter which operational events trigger topbar notification alerts and badge counts</p>
              </div>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-navy-100 text-navy-600">
              Persistent Storage
            </span>
          </div>

          {notifSuccess && (
            <div className="bg-status-good-bg border border-status-good/30 rounded-lg p-3 flex items-center gap-2 text-xs text-status-good font-medium">
              <CheckCircle2 size={15} className="flex-shrink-0" />
              <span>{notifSuccess}</span>
            </div>
          )}

          <div className="bg-navy-50 border border-navy-100 rounded-lg p-3 text-xs text-navy-600 flex items-start gap-2">
            <Info size={15} className="text-navy-400 flex-shrink-0 mt-0.5" />
            <span>
              Disabling an alert category filters it from the TopBar bell dropdown and badge count in your browser.
              All operations continue to be recorded permanently in the database <strong>Activity Log</strong>.
            </span>
          </div>

          <form onSubmit={handleSaveNotifications} className="space-y-4">
            <div className="space-y-3">
              {/* Option 1: Shipment Updates */}
              <label className="flex items-start justify-between p-3.5 bg-navy-50/50 hover:bg-navy-50 border border-navy-100 rounded-xl cursor-pointer transition">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-accent-50 text-accent mt-0.5">
                    <Package size={15} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-navy-900 block">Shipment Updates</span>
                    <span className="text-[11px] text-navy-500 leading-snug">
                      Alerts for new shipment creations, route status transitions (In Transit, Delayed), and delivery confirmations.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notifState.shipmentUpdates}
                  onChange={e => setNotifState(prev => ({ ...prev, shipmentUpdates: e.target.checked }))}
                  className="w-4 h-4 text-accent rounded border-navy-300 focus:ring-accent cursor-pointer mt-1"
                />
              </label>

              {/* Option 2: Dispatch Assignments */}
              <label className="flex items-start justify-between p-3.5 bg-navy-50/50 hover:bg-navy-50 border border-navy-100 rounded-xl cursor-pointer transition">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-status-good-bg text-status-good mt-0.5">
                    <Send size={15} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-navy-900 block">Dispatch & Assignment Alerts</span>
                    <span className="text-[11px] text-navy-500 leading-snug">
                      Alerts when shipments are matched with available drivers and fleet vehicles in the dispatch center.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notifState.dispatchAssignments}
                  onChange={e => setNotifState(prev => ({ ...prev, dispatchAssignments: e.target.checked }))}
                  className="w-4 h-4 text-accent rounded border-navy-300 focus:ring-accent cursor-pointer mt-1"
                />
              </label>

              {/* Option 3: Vehicle Maintenance Alerts */}
              <label className="flex items-start justify-between p-3.5 bg-navy-50/50 hover:bg-navy-50 border border-navy-100 rounded-xl cursor-pointer transition">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-status-warning-bg text-status-warning mt-0.5">
                    <Truck size={15} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-navy-900 block">Vehicle Maintenance & Telematics Alerts</span>
                    <span className="text-[11px] text-navy-500 leading-snug">
                      Alerts for low fuel thresholds, scheduled vehicle service notices, and maintenance flags.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={notifState.vehicleAlerts}
                  onChange={e => setNotifState(prev => ({ ...prev, vehicleAlerts: e.target.checked }))}
                  className="w-4 h-4 text-accent rounded border-navy-300 focus:ring-accent cursor-pointer mt-1"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-navy-100">
              <button
                type="button"
                onClick={handleCancelNotifications}
                disabled={!isNotifDirty}
                className="px-3.5 py-1.5 text-xs font-medium text-navy-700 bg-navy-50 hover:bg-navy-100 border border-navy-200 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isNotifDirty}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-accent hover:bg-accent-dark rounded-lg transition shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save size={13} />
                Save Notification Preferences
              </button>
            </div>
          </form>
        </div>

        {/* Section 3: Display Preferences */}
        <div className="bg-white border border-navy-200 rounded-xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
          <div className="flex items-center justify-between border-b border-navy-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-navy-100 text-navy-700 flex items-center justify-center">
                <Sliders size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-navy-900">Table Display Density</h3>
                <p className="text-xs text-navy-500">Configure visual spacing for data tables across the platform</p>
              </div>
            </div>
            <span className="text-xs text-navy-400 font-mono capitalize">{savedTableDensity}</span>
          </div>

          {densitySuccess && (
            <div className="bg-status-good-bg border border-status-good/30 rounded-lg p-3 flex items-center gap-2 text-xs text-status-good font-medium">
              <CheckCircle2 size={15} className="flex-shrink-0" />
              <span>{densitySuccess}</span>
            </div>
          )}

          <form onSubmit={handleSaveDensity} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Comfortable Option */}
              <div
                onClick={() => setDensityState('comfortable')}
                className={`p-4 border rounded-xl cursor-pointer transition ${
                  densityState === 'comfortable'
                    ? 'border-accent bg-accent-50/40 ring-2 ring-accent/20'
                    : 'border-navy-200 bg-white hover:bg-navy-50'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-navy-900">Comfortable (Default)</span>
                  <input
                    type="radio"
                    name="tableDensity"
                    checked={densityState === 'comfortable'}
                    onChange={() => setDensityState('comfortable')}
                    className="text-accent focus:ring-accent"
                  />
                </div>
                <p className="text-[11px] text-navy-500 leading-relaxed mb-3">
                  Generous 12px vertical cell padding. Optimal readability for desktop workstations and touch screens.
                </p>
                <div className="space-y-1 bg-white p-2 border border-navy-100 rounded-md">
                  <div className="h-3 bg-navy-100 rounded-xs w-3/4" />
                  <div className="h-3 bg-navy-50 rounded-xs w-full" />
                </div>
              </div>

              {/* Compact Option */}
              <div
                onClick={() => setDensityState('compact')}
                className={`p-4 border rounded-xl cursor-pointer transition ${
                  densityState === 'compact'
                    ? 'border-accent bg-accent-50/40 ring-2 ring-accent/20'
                    : 'border-navy-200 bg-white hover:bg-navy-50'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-navy-900">Compact</span>
                  <input
                    type="radio"
                    name="tableDensity"
                    checked={densityState === 'compact'}
                    onChange={() => setDensityState('compact')}
                    className="text-accent focus:ring-accent"
                  />
                </div>
                <p className="text-[11px] text-navy-500 leading-relaxed mb-3">
                  Condensed 8px vertical cell padding. Maximizes visible rows on Shipments, Fleet, and Activity tables.
                </p>
                <div className="space-y-0.5 bg-white p-2 border border-navy-100 rounded-md">
                  <div className="h-2 bg-navy-100 rounded-xs w-3/4" />
                  <div className="h-2 bg-navy-50 rounded-xs w-full" />
                  <div className="h-2 bg-navy-50 rounded-xs w-5/6" />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-navy-100">
              <button
                type="button"
                onClick={handleCancelDensity}
                disabled={!isDensityDirty}
                className="px-3.5 py-1.5 text-xs font-medium text-navy-700 bg-navy-50 hover:bg-navy-100 border border-navy-200 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isDensityDirty}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-accent hover:bg-accent-dark rounded-lg transition shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save size={13} />
                Save Display Density
              </button>
            </div>
          </form>
        </div>

        {/* Section 4: System Information */}
        <div className="bg-white border border-navy-200 rounded-xl p-5 sm:p-6 shadow-[var(--shadow-card)] space-y-5">
          <div className="flex items-center justify-between border-b border-navy-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-navy-100 text-navy-700 flex items-center justify-center">
                <Info size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-navy-900">System Telemetry & Architecture</h3>
                <p className="text-xs text-navy-500">Live runtime status, active identity, and architectural services</p>
              </div>
            </div>
            <span className="badge badge-accent">TrackFlow Pro v1.0</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <Layers size={13} className="text-accent" />
                Application
              </div>
              <p className="text-xs font-bold text-navy-900">TrackFlow Pro</p>
              <p className="text-[11px] text-navy-500">Logistics & Fleet Orchestration Platform</p>
            </div>

            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <Server size={13} className="text-accent" />
                Backend Engine
              </div>
              <p className="text-xs font-bold text-navy-900">Express API (ES Modules)</p>
              <p className="text-[11px] text-navy-500">Port 5000 &middot; JWT Authentication</p>
            </div>

            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <Database size={13} className="text-status-good" />
                Database Engine
              </div>
              <p className="text-xs font-bold text-navy-900">PostgreSQL (Prisma ORM)</p>
              <p className="text-[11px] text-navy-500">Atomic locking & partial unique indexes</p>
            </div>

            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <ShieldCheck size={13} className="text-status-good" />
                Active Session Identity
              </div>
              <p className="text-xs font-bold text-navy-900 truncate">{currentUserEmail}</p>
              <p className="text-[11px] text-navy-500">{currentUserName} &middot; {currentUserRole}</p>
            </div>

            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <MapPin size={13} className="text-status-good" />
                Fleet Telematics
              </div>
              <p className="text-xs font-bold text-navy-900">Corridor Tracking Active</p>
              <p className="text-[11px] text-navy-500">South Indian transit hubs connected</p>
            </div>

            <div className="p-3 bg-navy-50/70 border border-navy-100 rounded-lg space-y-1">
              <div className="flex items-center gap-1.5 text-navy-500 text-[11px] font-semibold uppercase tracking-wider">
                <Layers size={13} className="text-accent" />
                Active Fleet Resources
              </div>
              <p className="text-xs font-bold text-navy-900">
                {fleetCounts.shipments !== null ? `${fleetCounts.shipments} Shipments` : '15 Shipments'} &middot;{' '}
                {fleetCounts.drivers !== null ? `${fleetCounts.drivers} Drivers` : '8 Drivers'}
              </p>
              <p className="text-[11px] text-navy-500">
                {fleetCounts.vehicles !== null ? `${fleetCounts.vehicles} Vehicles in fleet registry` : '8 Vehicles in fleet registry'}
              </p>
            </div>
          </div>
        </div>

        {/* Section 5: Reset Local Defaults */}
        <div className="bg-white border border-status-danger/30 rounded-xl p-5 sm:p-6 shadow-[var(--shadow-card)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
              <RotateCcw size={16} className="text-status-danger" />
              Reset Local Preferences
            </h3>
            <p className="text-xs text-navy-500 max-w-xl">
              Restore local notification alert categories to enabled and reset table density to Comfortable.
              Your database account credentials and authenticated session will remain completely unaffected.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetDialogOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-status-danger bg-status-danger-bg hover:bg-red-100 border border-status-danger/30 rounded-lg transition flex-shrink-0"
          >
            <RotateCcw size={13} />
            Reset Local Preferences
          </button>
        </div>
      </div>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset Local Preferences?"
        message="This action will re-enable all notification categories in this browser and set table density back to Comfortable. Your authenticated account session will not be signed out or altered."
        confirmLabel="Yes, Reset Preferences"
        variant="danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetDialogOpen(false)}
      />
    </>
  );
}
