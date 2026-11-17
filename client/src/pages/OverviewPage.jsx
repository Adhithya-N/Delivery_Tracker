import { useState, useEffect, useCallback } from 'react';
import { Package, TruckIcon, Users, AlertTriangle, RefreshCw, AlertCircle } from 'lucide-react';
import { getDashboardSummary } from '../services/dashboardApi';
import { adaptDashboardSummary } from '../services/apiAdapters';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import LiveMapPanel from '../components/dashboard/LiveMapPanel';
import RecentShipments from '../components/dashboard/RecentShipments';
import ShipmentDrawer from '../components/dashboard/ShipmentDrawer';
import FleetSummary from '../components/dashboard/FleetSummary';
import ActivityFeed from '../components/dashboard/ActivityFeed';

/**
 * Overview / Dashboard page.
 * Powered by live PostgreSQL metrics from GET /api/dashboard/summary.
 */
export default function OverviewPage() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getDashboardSummary();
      if (response && response.data) {
        const adapted = adaptDashboardSummary(response.data);
        setDashboardData(adapted);
      } else {
        throw new Error('Received empty response from server.');
      }
    } catch (err) {
      setError(err.message || 'Failed to load live dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefreshAll = () => {
    fetchSummary();
    setRefreshKey(k => k + 1);
  };

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  // Derived metrics with safe fallbacks
  const kpis = dashboardData?.kpis || {
    active: 0,
    inTransit: 0,
    delayed: 0,
    delivered: 0,
    total: 0,
  };

  const fleet = dashboardData?.fleet || {
    availableDrivers: 0,
    totalDrivers: 0,
    inTransitVehicles: 0,
    availableVehicles: 0,
    maintenanceVehicles: 0,
    total: 0,
  };

  return (
    <>
      <PageHeader title="Overview" subtitle="Real-time logistics dashboard powered by live database metrics">
        <button
          onClick={handleRefreshAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-navy-200 text-navy-700 bg-white hover:bg-navy-50 disabled:opacity-50 transition shadow-xs"
          title="Refresh dashboard KPIs and live data"
          id="overview-refresh-btn"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin text-accent' : ''} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </PageHeader>

      {/* Error State Banner */}
      {error && (
        <div className="mb-6 p-4 bg-status-danger-bg border border-status-danger/30 rounded-xl flex items-center justify-between gap-3 text-sm text-status-danger">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="flex-shrink-0" />
            <span>
              <strong>Backend Connection Notice:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchSummary}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Package}
          label="Active Shipments"
          value={loading && !dashboardData ? '—' : kpis.active}
          subtitle="Excluding delivered"
        />
        <MetricCard
          icon={TruckIcon}
          label="In Transit"
          value={loading && !dashboardData ? '—' : kpis.inTransit}
          variant="default"
          subtitle="Currently moving"
        />
        <MetricCard
          icon={Users}
          label="Available Drivers"
          value={loading && !dashboardData ? '—' : fleet.availableDrivers}
          variant="good"
          subtitle={loading && !dashboardData ? 'Calculating...' : `of ${fleet.totalDrivers} total`}
        />
        <MetricCard
          icon={AlertTriangle}
          label="Delayed"
          value={loading && !dashboardData ? '—' : kpis.delayed}
          variant="danger"
          subtitle="Needs attention"
        />
      </div>

      {/* Live Map Panel (with live Socket.IO telemetry) */}
      <div className="mb-6">
        <LiveMapPanel onSelectShipment={setSelectedShipment} />
      </div>

      {/* Recent Shipments Table */}
      <div className="mb-6">
        <RecentShipments
          onSelectShipment={setSelectedShipment}
          refreshTrigger={refreshKey}
        />
      </div>

      {/* Bottom Row: Live Fleet Summary & Live Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <FleetSummary fleetData={dashboardData?.fleet} />
        <ActivityFeed activities={dashboardData?.activity?.recentEvents} />
      </div>

      {/* Shipment Details Drawer */}
      {selectedShipment && (
        <ShipmentDrawer
          shipment={selectedShipment}
          onClose={() => setSelectedShipment(null)}
          onShipmentUpdated={() => {
            handleRefreshAll();
          }}
        />
      )}
    </>
  );
}
