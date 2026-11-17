import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck,
  CheckCircle,
  Navigation,
  Wrench,
  RotateCcw,
  ArrowUpDown,
  Filter,
  Eye,
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  SearchX,
} from 'lucide-react';
import {
  formatVehicleStatus,
  getVehicleStatusVariant,
  timeAgo,
} from '../utils/helpers';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import SearchInput from '../components/ui/SearchInput';
import DataTable from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import VehicleMaintenancePanel from '../components/fleet/VehicleMaintenancePanel';
import VehicleDrawer from '../components/fleet/VehicleDrawer';
import CreateVehicleModal from '../components/fleet/CreateVehicleModal';
import { getVehicles } from '../services/vehicleApi';
import { getDashboardSummary } from '../services/dashboardApi';
import {
  adaptVehicle,
  adaptDashboardSummary,
  toBackendVehicleStatus,
} from '../services/apiAdapters';

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'available', label: 'Available' },
  { value: 'in_transit', label: 'In Transit' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'off_duty', label: 'Off Duty' },
];

const sortOptions = [
  { value: 'regNumber', label: 'Registration Plate' },
  { value: 'type', label: 'Vehicle Type' },
  { value: 'capacity', label: 'Capacity' },
  { value: 'createdAt', label: 'Registered Date' },
];

/**
 * Vehicles Management & Registry Page
 * Connected directly to PostgreSQL backend via REST APIs.
 */
export default function VehiclesPage() {
  // Controls state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('regNumber');
  const [sortOrder, setSortOrder] = useState('asc');

  // Pagination state
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [pagination, setPagination] = useState({
    page: 1,
    limit: pageSize,
    total: 0,
    totalPages: 1,
  });

  // Data state
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);

  // Overall database KPIs
  const [kpis, setKpis] = useState({
    total: 0,
    available: 0,
    inTransit: 0,
    maintenance: 0,
  });

  // Drawer & Modal state
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Debounce search by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleStatusFilterChange = (val) => {
    setStatusFilter(val);
    setPage(1);
  };

  // Fetch KPI counts from PostgreSQL summary endpoint
  const fetchSummaryKPIs = useCallback(async () => {
    try {
      const res = await getDashboardSummary();
      if (res?.data) {
        const adapted = adaptDashboardSummary(res.data);
        const f = adapted.fleet || {};
        setKpis({
          total: f.totalVehicles || 0,
          available: f.availableVehicles || 0,
          inTransit: f.inTransitVehicles || 0,
          maintenance: f.maintenanceVehicles || 0,
        });
      }
    } catch {
      // Fallback silently if summary unavailable
    }
  }, []);

  // Fetch live vehicles from backend
  const fetchVehicleList = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const backendStatus = toBackendVehicleStatus(statusFilter);

      const res = await getVehicles({
        page,
        limit: pageSize,
        status: backendStatus,
        search: debouncedSearch,
      });

      if (res?.data) {
        const adaptedList = res.data.map(adaptVehicle);
        setVehicles(adaptedList);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to load vehicles from server.');
      setVehicles([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchVehicleList();
  }, [fetchVehicleList]);

  useEffect(() => {
    fetchSummaryKPIs();
  }, [fetchSummaryKPIs]);

  // Client-side sort on current page result set
  const sortedVehicles = useMemo(() => {
    if (!vehicles || vehicles.length === 0) return [];

    return [...vehicles].sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'regNumber':
          comparison = (a.regNumber || '').localeCompare(b.regNumber || '');
          break;
        case 'type':
          comparison = (a.type || '').localeCompare(b.type || '');
          break;
        case 'capacity':
          comparison = (a.capacity || '').localeCompare(b.capacity || '');
          break;
        case 'createdAt':
        default:
          comparison = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [vehicles, sortBy, sortOrder]);

  const hasActiveFilters = search !== '' || statusFilter !== 'all';

  function handleResetFilters() {
    setSearch('');
    setStatusFilter('all');
    setSortBy('regNumber');
    setSortOrder('asc');
    setPage(1);
  }

  const handleMutationSuccess = (message) => {
    setSuccessBanner(message);
    fetchVehicleList();
    fetchSummaryKPIs();
    setTimeout(() => setSuccessBanner(null), 6000);
  };

  // Columns for Vehicle Registry Table
  const columns = [
    {
      key: 'regNumber',
      label: 'Registration Plate',
      render: row => (
        <span className="font-semibold text-navy-900 text-xs font-mono">
          {row.regNumber}
        </span>
      ),
    },
    {
      key: 'id',
      label: 'Backend ID',
      render: row => (
        <span className="font-mono text-[11px] text-navy-500">
          {row.backendId ? row.backendId.slice(0, 10) + '...' : row.id}
        </span>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: row => <span className="text-navy-700 text-xs font-medium">{row.type}</span>,
    },
    {
      key: 'status',
      label: 'Operational Status',
      render: row => {
        const variant = getVehicleStatusVariant(row.status);
        const text = formatVehicleStatus(row.status);
        return <span className={`badge badge-${variant}`}>{text}</span>;
      },
    },
    {
      key: 'capacity',
      label: 'Payload Capacity',
      render: row => <span className="text-navy-800 font-medium text-xs">{row.capacity || 'Standard'}</span>,
    },
    {
      key: 'fuelLevel',
      label: 'Fuel Tank',
      render: row => (
        <span className="text-navy-700 font-mono text-xs">
          {typeof row.fuelLevel === 'number' ? `${row.fuelLevel}%` : 'N/A'}
        </span>
      ),
    },
    {
      key: 'location',
      label: 'Current Location',
      render: row => <span className="text-navy-600 text-xs">{row.currentLocation || 'Central Yard'}</span>,
    },
    {
      key: 'lastServiceDate',
      label: 'Last Service',
      render: row => <span className="text-navy-500 text-xs">{timeAgo(row.lastServiceDate)}</span>,
    },
    {
      key: 'actions',
      label: 'Action',
      render: row => (
        <button
          onClick={e => {
            e.stopPropagation();
            setSelectedVehicle(row);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-50 rounded-md transition"
          aria-label={`View details for ${row.regNumber}`}
        >
          <Eye size={13} />
          Details
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Vehicles Management & Registry"
        subtitle="Monitor operational status, fuel metrics, maintenance records, and assignments via PostgreSQL backend."
      >
        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-full shadow-xs">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>Live Backend &middot; PostgreSQL</span>
          </div>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-accent hover:bg-accent-dark text-white rounded-lg text-xs font-semibold transition shadow-xs"
          >
            <Plus size={15} />
            <span>Register Vehicle</span>
          </button>
        </div>
      </PageHeader>

      {/* Success Banner */}
      {successBanner && (
        <div className="mb-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-emerald-600 flex-shrink-0" />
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

      {/* Error Banner */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-status-danger flex-shrink-0" />
            <span>
              <strong>Vehicle Service Error:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchVehicleList}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards (Derived from PostgreSQL database) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Truck}
          label="Total Fleet Units"
          value={kpis.total}
          subtitle="Registered vehicles in registry"
        />
        <MetricCard
          icon={CheckCircle}
          label="Available Units"
          value={kpis.available}
          variant="good"
          subtitle="Ready for dispatch deployment"
        />
        <MetricCard
          icon={Navigation}
          label="In Transit / Active"
          value={kpis.inTransit}
          variant="default"
          subtitle="Currently on shipment route"
        />
        <MetricCard
          icon={Wrench}
          label="In Maintenance"
          value={kpis.maintenance}
          variant="danger"
          subtitle="Under service or inspection"
        />
      </div>

      {/* Controls & Filter Panel */}
      <div className="bg-white border border-navy-200 rounded-xl p-4 mb-6 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search Input */}
          <div className="w-full lg:w-72">
            <SearchInput
              id="vehicles-page-search"
              value={search}
              onChange={setSearch}
              placeholder="Search registration, type..."
            />
          </div>

          {/* Filters & Sorting Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <Filter size={14} className="text-navy-400" />
              <label htmlFor="vehicles-status-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Status:
              </label>
              <select
                id="vehicles-status-select"
                value={statusFilter}
                onChange={e => handleStatusFilterChange(e.target.value)}
                className="text-xs bg-transparent text-navy-800 font-medium focus:outline-none cursor-pointer"
              >
                {statusOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Field */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <ArrowUpDown size={14} className="text-navy-400" />
              <label htmlFor="vehicles-sort-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Sort:
              </label>
              <select
                id="vehicles-sort-select"
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="text-xs bg-transparent text-navy-800 font-medium focus:outline-none cursor-pointer"
              >
                {sortOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setSortOrder(o => (o === 'asc' ? 'desc' : 'asc'))}
                className="text-xs font-bold text-accent px-1 hover:text-accent-dark transition"
                title={`Order: ${sortOrder.toUpperCase()}`}
              >
                {sortOrder === 'asc' ? '↑ ASC' : '↓ DESC'}
              </button>
            </div>

            {/* Reset Filters Button */}
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-status-danger bg-status-danger-bg hover:bg-red-100 rounded-lg transition"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-navy-500 pt-1 border-t border-navy-100">
          <span>
            Showing <strong className="text-navy-800 font-semibold">{sortedVehicles.length}</strong> vehicles on this page (Total in DB:{' '}
            <strong className="text-navy-800 font-semibold">{pagination.total}</strong>)
          </span>
          {hasActiveFilters && (
            <span className="text-accent font-medium">Filters active</span>
          )}
        </div>
      </div>

      {/* Main Content: Loading / Empty / Data Table */}
      {loading ? (
        <div className="bg-white border border-navy-200 rounded-xl p-12 text-center shadow-[var(--shadow-card)]">
          <RefreshCw size={28} className="animate-spin text-accent mx-auto mb-3" />
          <p className="text-sm font-semibold text-navy-800">Loading live fleet vehicles from PostgreSQL...</p>
          <p className="text-xs text-navy-400 mt-1">Fetching vehicle telemetry and registry records</p>
        </div>
      ) : sortedVehicles.length === 0 ? (
        <div className="bg-white border border-navy-200 rounded-xl p-10 shadow-[var(--shadow-card)]">
          <EmptyState
            icon={SearchX}
            title="No vehicles found"
            message={
              hasActiveFilters
                ? 'No vehicle records match your current search terms and operational status filters.'
                : 'No vehicles are currently registered in the database. Use the button above to register one.'
            }
          />
          <div className="flex justify-center gap-3 mt-4">
            {hasActiveFilters ? (
              <button
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-4 py-2 bg-accent text-white text-xs font-semibold rounded-lg hover:bg-accent-dark transition shadow-xs"
              >
                <RotateCcw size={14} />
                Clear all filters
              </button>
            ) : (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex items-center gap-1 px-4 py-2 bg-accent text-white text-xs font-semibold rounded-lg hover:bg-accent-dark transition shadow-xs"
              >
                <Plus size={14} />
                Register First Vehicle
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
            <DataTable
              columns={columns}
              data={sortedVehicles}
              onRowClick={setSelectedVehicle}
            />
          </div>

          {/* Server-Side Pagination Bar */}
          <div className="bg-white border border-navy-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[var(--shadow-card)] text-xs text-navy-700">
            <div>
              Showing <span className="font-semibold text-navy-900">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-navy-900">
                {Math.min(page * pageSize, pagination.total)}
              </span>{' '}
              of <span className="font-semibold text-navy-900">{pagination.total}</span> vehicles
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-navy-200 bg-white text-navy-700 hover:bg-navy-50 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium"
                aria-label="Previous page"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>

              <span className="px-2 font-medium">
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <button
                onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
                disabled={page >= pagination.totalPages || loading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-navy-200 bg-white text-navy-700 hover:bg-navy-50 disabled:opacity-40 disabled:cursor-not-allowed transition font-medium"
                aria-label="Next page"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {/* Maintenance Section */}
          <VehicleMaintenancePanel vehicles={vehicles} onSelectVehicle={setSelectedVehicle} />
        </div>
      )}

      {/* Vehicle Details Drawer */}
      {selectedVehicle && (
        <VehicleDrawer
          vehicle={selectedVehicle}
          onClose={() => setSelectedVehicle(null)}
          onVehicleUpdated={updated => {
            handleMutationSuccess(`Vehicle '${updated.regNumber}' status updated to '${formatVehicleStatus(updated.status)}'.`);
          }}
        />
      )}

      {/* Create Vehicle Modal */}
      <CreateVehicleModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={(newVehicle, message) => {
          handleMutationSuccess(message || `Vehicle '${newVehicle.regNumber}' registered successfully.`);
        }}
      />
    </>
  );
}
