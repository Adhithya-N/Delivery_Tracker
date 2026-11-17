import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Users,
  CheckCircle,
  Navigation,
  Coffee,
  RotateCcw,
  ArrowUpDown,
  Filter,
  Eye,
  Star,
  UserPlus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  SearchX,
} from 'lucide-react';
import {
  formatDriverStatus,
  getDriverStatusVariant,
} from '../utils/helpers';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import SearchInput from '../components/ui/SearchInput';
import DataTable from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import DriverDrawer from '../components/drivers/DriverDrawer';
import CreateDriverModal from '../components/drivers/CreateDriverModal';
import { getDrivers } from '../services/driverApi';
import { getDashboardSummary } from '../services/dashboardApi';
import {
  adaptDriver,
  adaptDashboardSummary,
  toBackendDriverStatus,
} from '../services/apiAdapters';

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'available', label: 'Available' },
  { value: 'on_trip', label: 'On Delivery / Trip' },
  { value: 'off_duty', label: 'Off Duty / Inactive' },
];

const sortOptions = [
  { value: 'name', label: 'Driver Name' },
  { value: 'rating', label: 'Rating' },
  { value: 'completedDeliveries', label: 'Completed Deliveries' },
  { value: 'createdAt', label: 'Registered Date' },
];

/**
 * Drivers Management Page
 * Connected directly to PostgreSQL backend via REST APIs.
 * Supports server-side pagination, status filtering, and search.
 */
export default function DriversPage() {
  // Controls state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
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
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);

  // Overall database KPIs
  const [kpis, setKpis] = useState({
    total: 0,
    available: 0,
    onTrip: 0,
    offDuty: 0,
  });

  // Drawer & Modal state
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Monotonic sequence ref to prevent stale async responses
  const requestIdRef = useRef(0);

  // Debounce search input by 300ms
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
          total: f.totalDrivers || 0,
          available: f.availableDrivers || 0,
          onTrip: f.onTripDrivers || 0,
          offDuty: f.offDutyDrivers || 0,
        });
      }
    } catch {
      // Fallback silently if summary unavailable
    }
  }, []);

  // Fetch live drivers from backend
  const fetchDriverList = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setError(null);

      const backendStatus = toBackendDriverStatus(statusFilter);

      const res = await getDrivers({
        page,
        limit: pageSize,
        status: backendStatus,
        search: debouncedSearch,
      });

      // Discard stale out-of-order responses
      if (currentRequestId !== requestIdRef.current) return;

      if (res?.data) {
        const adaptedList = res.data.map(adaptDriver);
        setDrivers(adaptedList);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      if (currentRequestId === requestIdRef.current) {
        setError(err.message || 'Failed to load drivers from server.');
        setDrivers([]);
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [page, pageSize, statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchDriverList();
  }, [fetchDriverList]);

  useEffect(() => {
    fetchSummaryKPIs();
  }, [fetchSummaryKPIs]);

  // Client-side sort on current page result set
  const sortedDrivers = useMemo(() => {
    if (!drivers || drivers.length === 0) return [];

    return [...drivers].sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'name':
          comparison = (a.name || '').localeCompare(b.name || '');
          break;
        case 'rating':
          comparison = (Number(a.rating) || 0) - (Number(b.rating) || 0);
          break;
        case 'completedDeliveries':
          comparison = (Number(a.completedDeliveries) || 0) - (Number(b.completedDeliveries) || 0);
          break;
        case 'createdAt':
        default:
          comparison = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [drivers, sortBy, sortOrder]);

  const hasActiveFilters = search !== '' || statusFilter !== 'all';

  function handleResetFilters() {
    setSearch('');
    setStatusFilter('all');
    setSortBy('name');
    setSortOrder('asc');
    setPage(1);
  }

  const handleMutationSuccess = (message) => {
    setSuccessBanner(message);
    fetchDriverList();
    fetchSummaryKPIs();
    setTimeout(() => setSuccessBanner(null), 6000);
  };

  // Column definitions for Drivers Table
  const columns = [
    {
      key: 'driver',
      label: 'Driver Name & ID',
      render: row => {
        const initials = (row.name || 'D')
          .split(' ')
          .map(n => n[0])
          .join('')
          .substring(0, 2)
          .toUpperCase();

        return (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-accent/10 text-accent font-bold text-xs flex items-center justify-center flex-shrink-0">
              {initials}
            </div>
            <div>
              <span className="font-semibold text-navy-900 block text-xs">{row.name}</span>
              <span className="font-mono text-[11px] text-navy-500">
                {row.backendId ? row.backendId.slice(0, 10) + '...' : row.id}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'phone',
      label: 'Phone Number',
      render: row => <span className="text-navy-700 text-xs font-mono">{row.phone || 'N/A'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: row => {
        const variant = getDriverStatusVariant(row.status);
        const text = formatDriverStatus(row.status);
        return <span className={`badge badge-${variant}`}>{text}</span>;
      },
    },
    {
      key: 'license',
      label: 'License Number',
      render: row => (
        <span className="font-mono text-xs text-navy-700">
          {row.licenseNumber || row.licenseNo || 'Pending'}
        </span>
      ),
    },
    {
      key: 'city',
      label: 'Home Base Hub',
      render: row => <span className="text-navy-600 text-xs">{row.baseCity || 'Central Hub'}</span>,
    },
    {
      key: 'completed',
      label: 'Deliveries',
      render: row => (
        <span className="text-navy-800 font-semibold text-xs">{row.completedDeliveries || 0}</span>
      ),
    },
    {
      key: 'rating',
      label: 'Rating',
      render: row => (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
          <Star size={12} className="fill-amber-400 text-amber-400" />
          {row.rating}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: row => (
        <button
          onClick={e => {
            e.stopPropagation();
            setSelectedDriver(row);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-50 rounded-md transition"
          aria-label={`View details for ${row.name}`}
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
        title="Drivers Management"
        subtitle="Manage logistics personnel, duty status, active delivery routes, and ratings in PostgreSQL backend."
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
            <UserPlus size={15} />
            <span>Register Driver</span>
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
              <strong>Driver Service Error:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchDriverList}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards (Derived from PostgreSQL database) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Users}
          label="Total Drivers"
          value={kpis.total}
          subtitle="Registered fleet personnel"
        />
        <MetricCard
          icon={CheckCircle}
          label="Available Drivers"
          value={kpis.available}
          variant="good"
          subtitle="Ready for dispatch assignment"
        />
        <MetricCard
          icon={Navigation}
          label="On Delivery / Trip"
          value={kpis.onTrip}
          variant="default"
          subtitle="Currently on active route"
        />
        <MetricCard
          icon={Coffee}
          label="Inactive / Off Duty"
          value={kpis.offDuty}
          variant="danger"
          subtitle="Off duty or rest cycle"
        />
      </div>

      {/* Controls & Filter Panel */}
      <div className="bg-white border border-navy-200 rounded-xl p-4 mb-6 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search Input */}
          <div className="w-full lg:w-72">
            <SearchInput
              id="drivers-page-search"
              value={search}
              onChange={setSearch}
              placeholder="Search driver name..."
            />
          </div>

          {/* Filters & Sorting Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <Filter size={14} className="text-navy-400" />
              <label htmlFor="drivers-status-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Status:
              </label>
              <select
                id="drivers-status-select"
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
              <label htmlFor="drivers-sort-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Sort:
              </label>
              <select
                id="drivers-sort-select"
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
            Showing <strong className="text-navy-800 font-semibold">{sortedDrivers.length}</strong> drivers on this page (Total in DB:{' '}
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
          <p className="text-sm font-semibold text-navy-800">Loading live drivers from PostgreSQL...</p>
          <p className="text-xs text-navy-400 mt-1">Fetching fleet personnel and live status records</p>
        </div>
      ) : sortedDrivers.length === 0 ? (
        <div className="bg-white border border-navy-200 rounded-xl p-10 shadow-[var(--shadow-card)]">
          <EmptyState
            icon={SearchX}
            title="No drivers found"
            message={
              hasActiveFilters
                ? 'No driver records match your current search terms and status filters.'
                : 'No drivers are currently registered in the database. Use the button above to register one.'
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
                <UserPlus size={14} />
                Register First Driver
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
            <DataTable
              columns={columns}
              data={sortedDrivers}
              onRowClick={setSelectedDriver}
            />
          </div>

          {/* Server-Side Pagination Bar */}
          <div className="bg-white border border-navy-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[var(--shadow-card)] text-xs text-navy-700">
            <div>
              Showing <span className="font-semibold text-navy-900">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-navy-900">
                {Math.min(page * pageSize, pagination.total)}
              </span>{' '}
              of <span className="font-semibold text-navy-900">{pagination.total}</span> drivers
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
        </div>
      )}

      {/* Driver Details Drawer */}
      {selectedDriver && (
        <DriverDrawer
          driver={selectedDriver}
          onClose={() => setSelectedDriver(null)}
          onDriverUpdated={updated => {
            handleMutationSuccess(`Driver '${updated.name}' status updated to '${formatDriverStatus(updated.status)}'.`);
          }}
        />
      )}

      {/* Create Driver Modal */}
      <CreateDriverModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={(newDriver, message) => {
          handleMutationSuccess(message || `Driver '${newDriver.name}' registered successfully.`);
        }}
      />
    </>
  );
}
