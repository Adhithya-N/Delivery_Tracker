import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Package,
  Truck,
  AlertTriangle,
  CheckCircle,
  RotateCcw,
  ArrowUpDown,
  Filter,
  Eye,
  Plus,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  SearchX,
} from 'lucide-react';
import { timeAgo } from '../utils/helpers';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import StatusBadge from '../components/ui/StatusBadge';
import PriorityBadge from '../components/ui/PriorityBadge';
import SearchInput from '../components/ui/SearchInput';
import DataTable from '../components/ui/DataTable';
import EmptyState from '../components/ui/EmptyState';
import ShipmentDrawer from '../components/dashboard/ShipmentDrawer';
import CreateShipmentModal from '../components/shipments/CreateShipmentModal';
import { getShipments } from '../services/shipmentApi';
import { getDashboardSummary } from '../services/dashboardApi';
import {
  adaptShipment,
  adaptDashboardSummary,
  toBackendShipmentStatus,
  toBackendPriority,
} from '../services/apiAdapters';

const statusOptions = ['all', 'Created', 'Assigned', 'In Transit', 'Delayed', 'Delivered'];
const priorityOptions = ['all', 'High', 'Medium', 'Low'];
const sortOptions = [
  { value: 'id', label: 'Shipment ID' },
  { value: 'eta', label: 'Estimated Delivery (ETA)' },
  { value: 'priority', label: 'Priority' },
  { value: 'createdAt', label: 'Created Date' },
];

/**
 * Shipments Management Page
 * Connected directly to PostgreSQL backend via REST APIs.
 * Supports server-side pagination, status filtering, priority filtering, and search.
 */
export default function ShipmentsPage() {
  // Control state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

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
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successBanner, setSuccessBanner] = useState(null);

  // Overall database KPIs
  const [summaryKPIs, setSummaryKPIs] = useState({
    total: 0,
    inTransit: 0,
    delayed: 0,
    delivered: 0,
  });

  // Modal & Drawer state
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Monotonic sequence ref to prevent stale async responses
  const requestIdRef = useRef(0);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // Reset to page 1 on new search term
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset to page 1 when filters change
  const handleStatusFilterChange = (val) => {
    setStatusFilter(val);
    setPage(1);
  };

  const handlePriorityFilterChange = (val) => {
    setPriorityFilter(val);
    setPage(1);
  };

  // Fetch KPI summary from backend
  const fetchSummaryKPIs = useCallback(async () => {
    try {
      const summaryRes = await getDashboardSummary();
      if (summaryRes?.data) {
        const adapted = adaptDashboardSummary(summaryRes.data);
        setSummaryKPIs({
          total: adapted.kpis.total || 0,
          inTransit: adapted.kpis.inTransit || 0,
          delayed: adapted.kpis.delayed || 0,
          delivered: adapted.kpis.delivered || 0,
        });
      }
    } catch {
      // If summary fails, retain previous KPI counts
    }
  }, []);

  // Fetch live shipments from backend
  const fetchShipmentList = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setError(null);

      const backendStatus = toBackendShipmentStatus(statusFilter);
      const backendPriority = toBackendPriority(priorityFilter);

      const res = await getShipments({
        page,
        limit: pageSize,
        status: backendStatus,
        priority: backendPriority,
        search: debouncedSearch,
      });

      // Discard stale out-of-order responses
      if (currentRequestId !== requestIdRef.current) return;

      if (res?.data) {
        const adaptedList = res.data.map(adaptShipment);
        setShipments(adaptedList);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      if (currentRequestId === requestIdRef.current) {
        setError(err.message || 'Failed to load shipments from server.');
        setShipments([]);
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [page, pageSize, statusFilter, priorityFilter, debouncedSearch]);

  // Initial and reactive load
  useEffect(() => {
    fetchShipmentList();
  }, [fetchShipmentList]);

  useEffect(() => {
    fetchSummaryKPIs();
  }, [fetchSummaryKPIs]);

  // Client-side sort on current page result set
  const sortedShipments = useMemo(() => {
    if (!shipments || shipments.length === 0) return [];

    return [...shipments].sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'id':
          comparison = (a.trackingNumber || a.id).localeCompare(b.trackingNumber || b.id);
          break;
        case 'eta':
          comparison = new Date(a.eta || 0) - new Date(b.eta || 0);
          break;
        case 'priority': {
          const priorityWeights = { High: 3, Medium: 2, Low: 1 };
          comparison = (priorityWeights[a.priority] || 0) - (priorityWeights[b.priority] || 0);
          break;
        }
        case 'createdAt':
        default:
          comparison = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
          break;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [shipments, sortBy, sortOrder]);

  const hasActiveFilters =
    search !== '' || statusFilter !== 'all' || priorityFilter !== 'all';

  function handleResetFilters() {
    setSearch('');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  }

  // Refresh both list and KPIs after mutations
  const handleDataMutationSuccess = (message) => {
    setSuccessBanner(message);
    fetchShipmentList();
    fetchSummaryKPIs();
    setTimeout(() => {
      setSuccessBanner(null);
    }, 6000);
  };

  // Table column configuration
  const columns = [
    {
      key: 'id',
      label: 'Shipment ID',
      render: row => (
        <span className="font-semibold text-navy-900 font-mono text-xs hover:text-accent transition">
          {row.trackingNumber || row.id}
        </span>
      ),
    },
    {
      key: 'route',
      label: 'Route',
      render: row => (
        <div className="flex items-center gap-1.5 text-navy-800">
          <span className="font-medium">{row.origin}</span>
          <span className="text-navy-400 text-xs">&rarr;</span>
          <span className="font-medium">{row.destination}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: row => <StatusBadge status={row.status} />,
    },
    {
      key: 'priority',
      label: 'Priority',
      render: row => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'driver',
      label: 'Assigned Driver',
      render: row => {
        const driverName = row.driver?.name;
        return driverName ? (
          <span className="text-navy-800 font-medium">{driverName}</span>
        ) : (
          <span className="text-navy-400 italic text-xs">Unassigned</span>
        );
      },
    },
    {
      key: 'vehicle',
      label: 'Vehicle',
      render: row => {
        const regNumber = row.vehicle?.registrationNumber || row.vehicle?.regNumber;
        return regNumber ? (
          <span className="text-navy-700 text-xs bg-navy-100 px-2 py-0.5 rounded font-mono">
            {regNumber}
          </span>
        ) : (
          <span className="text-navy-400 italic text-xs">Unassigned</span>
        );
      },
    },
    {
      key: 'eta',
      label: 'Est. Delivery',
      render: row => (
        <span className="text-navy-600 text-xs">
          {row.eta ? timeAgo(row.eta) : 'Pending'}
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
            setSelectedShipment(row);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-50 rounded-md transition"
          aria-label={`View details for ${row.trackingNumber || row.id}`}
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
        title="Shipments Management"
        subtitle="Monitor, track, and filter all logistics shipments in real time via PostgreSQL backend."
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
            <span>Create Shipment</span>
          </button>
        </div>
      </PageHeader>

      {/* Success Notification Banner */}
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

      {/* Server Error Notification Banner */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-status-danger flex-shrink-0" />
            <span>
              <strong>Shipment Service Error:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchShipmentList}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards (Reflects live PostgreSQL dataset) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Package}
          label="Total Shipments"
          value={summaryKPIs.total}
          subtitle="All registered shipments in database"
        />
        <MetricCard
          icon={Truck}
          label="In Transit"
          value={summaryKPIs.inTransit}
          variant="default"
          subtitle="Currently on route"
        />
        <MetricCard
          icon={AlertTriangle}
          label="Delayed"
          value={summaryKPIs.delayed}
          variant="danger"
          subtitle="Requires attention"
        />
        <MetricCard
          icon={CheckCircle}
          label="Delivered"
          value={summaryKPIs.delivered}
          variant="good"
          subtitle="Completed deliveries"
        />
      </div>

      {/* Filter and Control Panel */}
      <div className="bg-white border border-navy-200 rounded-xl p-4 mb-6 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search Box */}
          <div className="w-full lg:w-72">
            <SearchInput
              id="shipments-page-search"
              value={search}
              onChange={setSearch}
              placeholder="Search tracking, origin, destination..."
            />
          </div>

          {/* Filters & Sorting Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <Filter size={14} className="text-navy-400" />
              <label htmlFor="shipments-status-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Status:
              </label>
              <select
                id="shipments-status-select"
                value={statusFilter}
                onChange={e => handleStatusFilterChange(e.target.value)}
                className="text-xs bg-transparent text-navy-800 font-medium focus:outline-none cursor-pointer"
              >
                {statusOptions.map(opt => (
                  <option key={opt} value={opt}>
                    {opt === 'all' ? 'All Statuses' : opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority Filter */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <label htmlFor="shipments-priority-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Priority:
              </label>
              <select
                id="shipments-priority-select"
                value={priorityFilter}
                onChange={e => handlePriorityFilterChange(e.target.value)}
                className="text-xs bg-transparent text-navy-800 font-medium focus:outline-none cursor-pointer"
              >
                {priorityOptions.map(opt => (
                  <option key={opt} value={opt}>
                    {opt === 'all' ? 'All Priorities' : `${opt} Priority`}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Field */}
            <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-200 rounded-lg px-2.5 py-1.5">
              <ArrowUpDown size={14} className="text-navy-400" />
              <label htmlFor="shipments-sort-select" className="text-xs text-navy-500 font-medium hidden sm:inline">
                Sort:
              </label>
              <select
                id="shipments-sort-select"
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
            Showing <strong className="text-navy-800 font-semibold">{sortedShipments.length}</strong> records on this page (Total in DB:{' '}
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
          <p className="text-sm font-semibold text-navy-800">Loading live shipments from PostgreSQL...</p>
          <p className="text-xs text-navy-400 mt-1">Executing paginated query with relational driver and vehicle data</p>
        </div>
      ) : sortedShipments.length === 0 ? (
        <div className="bg-white border border-navy-200 rounded-xl p-10 shadow-[var(--shadow-card)]">
          <EmptyState
            icon={SearchX}
            title="No shipments found"
            message={
              hasActiveFilters
                ? 'No shipment records match your current search, status, or priority filter combinations.'
                : 'No shipments are currently registered in the database. Use the button above to create one.'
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
                Create First Shipment
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
            <DataTable
              columns={columns}
              data={sortedShipments}
              onRowClick={setSelectedShipment}
            />
          </div>

          {/* Server-Side Pagination Controls */}
          <div className="bg-white border border-navy-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[var(--shadow-card)] text-xs text-navy-700">
            <div>
              Showing <span className="font-semibold text-navy-900">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-navy-900">
                {Math.min(page * pageSize, pagination.total)}
              </span>{' '}
              of <span className="font-semibold text-navy-900">{pagination.total}</span> shipments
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

      {/* Shipment Details Drawer */}
      {selectedShipment && (
        <ShipmentDrawer
          shipment={selectedShipment}
          onClose={() => setSelectedShipment(null)}
          onShipmentUpdated={(updated) => {
            handleDataMutationSuccess(
              `Shipment ${updated.trackingNumber || updated.id} status successfully updated to '${updated.status}'.`
            );
          }}
        />
      )}

      {/* Create Shipment Modal */}
      <CreateShipmentModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={(newShipment, message) => {
          handleDataMutationSuccess(message || `Shipment ${newShipment.trackingNumber || newShipment.id} created successfully.`);
        }}
      />
    </>
  );
}
