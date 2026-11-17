import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  Package,
  Send,
  Truck,
  RotateCcw,
  List,
  GitCommit,
  ShieldCheck,
  SearchX,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { getActivities } from '../services/activityApi';
import { getDashboardSummary } from '../services/dashboardApi';
import { adaptActivity, toBackendActivityType } from '../services/apiAdapters';
import PageHeader from '../components/ui/PageHeader';
import MetricCard from '../components/ui/MetricCard';
import SearchInput from '../components/ui/SearchInput';
import EmptyState from '../components/ui/EmptyState';
import ActivityTimeline from '../components/activity/ActivityTimeline';
import ActivityTable from '../components/activity/ActivityTable';
import ActivityDrawer from '../components/activity/ActivityDrawer';

/**
 * Activity & Event History Page.
 * Connected to live PostgreSQL audit records via GET /api/activity with server-side pagination & filtering.
 */
export default function ActivityPage() {
  // Query parameters state
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [shipmentFilter, setShipmentFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // View presentation state
  const [viewMode, setViewMode] = useState('timeline'); // 'timeline' | 'table'
  const [selectedActivity, setSelectedActivity] = useState(null);

  // Data fetching state
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: pageSize, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Top summary KPIs from dashboard summary
  const [summaryKPIs, setSummaryKPIs] = useState({
    total: 0,
    shipmentEvents: 0,
    dispatchEvents: 0,
    fleetEvents: 0,
  });

  // Debounce search input by 350ms to prevent excessive backend requests
  const debounceTimerRef = useRef(null);
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1); // Reset to page 1 on new search term
    }, 350);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [searchTerm]);

  // Reset page to 1 when filters change
  const handleCategoryChange = (e) => {
    setCategoryFilter(e.target.value);
    setPage(1);
  };

  const handleShipmentFilterChange = (e) => {
    setShipmentFilter(e.target.value);
    setPage(1);
  };

  const handleSortChange = (e) => {
    setSortBy(e.target.value);
    setPage(1);
  };

  // Fetch activities from backend
  const fetchActivityData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const backendType = toBackendActivityType(categoryFilter);
      const response = await getActivities({
        page,
        limit: pageSize,
        type: backendType,
        search: debouncedSearch,
        sort: sortBy === 'oldest' ? 'asc' : 'desc',
        shipmentId: shipmentFilter !== 'all' ? shipmentFilter : undefined,
      });

      if (response && Array.isArray(response.data)) {
        const adaptedList = response.data.map(adaptActivity);
        setActivities(adaptedList);
        setPagination(response.pagination || { page, limit: pageSize, total: adaptedList.length, totalPages: 1 });
      } else {
        throw new Error('Invalid response structure received from Activity API.');
      }
    } catch (err) {
      setError(err.message || 'Failed to retrieve activity records.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, categoryFilter, shipmentFilter, sortBy]);

  // Fetch dashboard aggregate KPIs for metric cards
  useEffect(() => {
    let isMounted = true;
    async function loadKPIs() {
      try {
        const res = await getDashboardSummary();
        if (res && res.data && isMounted) {
          const total = res.data.activity?.total || 0;
          setSummaryKPIs({
            total,
            shipmentEvents: res.data.shipments?.total || 0,
            dispatchEvents: res.data.dispatch?.activeAssignments || 0,
            fleetEvents: res.data.fleet?.vehicles?.maintenance || 0,
          });
        }
      } catch {
        // Soft-fail for top KPI cards if summary fails
      }
    }
    loadKPIs();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch activities on parameter changes
  useEffect(() => {
    fetchActivityData();
  }, [fetchActivityData]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
    categoryFilter !== 'all' ||
    shipmentFilter !== 'all' ||
    sortBy !== 'newest'
  );

  function handleResetFilters() {
    setSearchTerm('');
    setDebouncedSearch('');
    setCategoryFilter('all');
    setShipmentFilter('all');
    setSortBy('newest');
    setPage(1);
  }

  // Predefined known shipment tracking IDs for quick filtering
  const knownShipmentIds = [
    'TRK-1001', 'TRK-1002', 'TRK-1003', 'TRK-1004', 'TRK-1005',
    'TRK-1006', 'TRK-1007', 'TRK-1008', 'TRK-1009', 'TRK-1010',
    'TRK-1011', 'TRK-1012', 'TRK-1013', 'TRK-1014', 'TRK-1015',
  ];

  return (
    <>
      <PageHeader
        title="Activity & Event History"
        subtitle="Live chronological audit trail and operational timeline fetched directly from PostgreSQL database."
      >
        <div className="flex items-center gap-2">
          {/* Refresh button */}
          <button
            onClick={fetchActivityData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-navy-200 text-navy-700 bg-white hover:bg-navy-50 disabled:opacity-50 transition shadow-xs"
            title="Refresh activity logs"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin text-accent' : ''} />
            <span>Refresh</span>
          </button>

          {/* View mode toggle */}
          <div className="flex items-center bg-navy-100 p-0.5 rounded-lg border border-navy-200">
            <button
              onClick={() => setViewMode('timeline')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                viewMode === 'timeline'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
              aria-label="Timeline view"
            >
              <GitCommit size={14} />
              Timeline
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                viewMode === 'table'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
              aria-label="Table view"
            >
              <List size={14} />
              Table
            </button>
          </div>
        </div>
      </PageHeader>

      {/* Live Database Integration Banner */}
      <div className="mb-6 bg-navy-50 border border-navy-200 rounded-xl p-3 flex items-center justify-between gap-3 text-xs text-navy-600">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-status-good flex-shrink-0" />
          <span>
            <strong>PostgreSQL Live Audit Trail:</strong> Displaying server-side paginated activity events from the centralized PostgreSQL database.
          </span>
        </div>
        <span className="text-[11px] text-navy-500 font-mono hidden md:inline">
          {pagination.total} total recorded events (Page {pagination.page} of {pagination.totalPages})
        </span>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={Activity}
          label="Total Activity Events"
          value={summaryKPIs.total || pagination.total}
          variant="default"
          subtitle="All logged operational events"
        />
        <MetricCard
          icon={Package}
          label="Total Shipments"
          value={summaryKPIs.shipmentEvents || '—'}
          variant="accent"
          subtitle="Managed in system"
        />
        <MetricCard
          icon={Send}
          label="Active Dispatches"
          value={summaryKPIs.dispatchEvents || '—'}
          variant="good"
          subtitle="Routes currently assigned"
        />
        <MetricCard
          icon={Truck}
          label="Maintenance Alerts"
          value={summaryKPIs.fleetEvents || '0'}
          variant="warning"
          subtitle="Fleet service notices"
        />
      </div>

      {/* Filter and Search Controls Bar */}
      <div className="bg-white border border-navy-200 rounded-xl p-4 shadow-[var(--shadow-card)] mb-6 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search Input */}
          <div className="lg:col-span-4">
            <SearchInput
              id="activity-search"
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Search description, tracking #, driver, vehicle..."
            />
          </div>

          {/* Category Filter */}
          <div className="lg:col-span-3">
            <select
              id="activity-category-filter"
              value={categoryFilter}
              onChange={handleCategoryChange}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-800 focus:outline-none focus:ring-2 focus:ring-accent"
              aria-label="Filter by event category"
            >
              <option value="all">All Categories</option>
              <option value="shipment_created">Shipment Created</option>
              <option value="status_change">Status Change</option>
              <option value="driver_assigned">Driver Assigned</option>
              <option value="delivery_completed">Delivery Completed</option>
              <option value="vehicle_alert">Vehicle Alert</option>
              <option value="system_notice">System Notice</option>
            </select>
          </div>

          {/* Shipment ID Filter */}
          <div className="lg:col-span-2">
            <select
              id="activity-shipment-filter"
              value={shipmentFilter}
              onChange={handleShipmentFilterChange}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-800 focus:outline-none focus:ring-2 focus:ring-accent"
              aria-label="Filter by shipment ID"
            >
              <option value="all">All Shipments</option>
              {knownShipmentIds.map(id => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="lg:col-span-2">
            <select
              id="activity-sort-order"
              value={sortBy}
              onChange={handleSortChange}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-800 focus:outline-none focus:ring-2 focus:ring-accent"
              aria-label="Sort activity events"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
            </select>
          </div>

          {/* Clear Filters CTA */}
          <div className="lg:col-span-1 flex justify-end">
            <button
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              title="Reset all filters"
              className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-navy-200 text-navy-700 bg-navy-50 hover:bg-navy-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <RotateCcw size={13} />
              <span className="lg:hidden">Reset</span>
            </button>
          </div>
        </div>

        {/* Active Filters Badges Indicator */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-navy-100 text-xs">
            <span className="text-navy-500 font-medium">Active filters:</span>
            {searchTerm.trim() && (
              <span className="badge badge-accent">
                Search: &ldquo;{searchTerm}&rdquo;
              </span>
            )}
            {categoryFilter !== 'all' && (
              <span className="badge badge-neutral">
                Category: {categoryFilter}
              </span>
            )}
            {shipmentFilter !== 'all' && (
              <span className="badge badge-neutral">
                Shipment: {shipmentFilter}
              </span>
            )}
            {sortBy !== 'newest' && (
              <span className="badge badge-neutral">
                Order: Oldest first
              </span>
            )}
            <button
              onClick={handleResetFilters}
              className="text-xs text-accent hover:underline ml-1 font-semibold"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Error State Banner */}
      {error && (
        <div className="mb-6 p-4 bg-status-danger-bg border border-status-danger/30 rounded-xl flex items-center justify-between gap-3 text-sm text-status-danger">
          <div className="flex items-center gap-2">
            <AlertCircle size={18} className="flex-shrink-0" />
            <span>
              <strong>Activity Retrieval Error:</strong> {error}
            </span>
          </div>
          <button
            onClick={fetchActivityData}
            className="px-3 py-1 bg-status-danger text-white text-xs font-semibold rounded-lg hover:bg-status-danger/90 transition shadow-xs flex-shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Content with Loading / Empty / Data states */}
      {loading ? (
        <div className="bg-white border border-navy-200 rounded-xl p-12 text-center shadow-[var(--shadow-card)]">
          <RefreshCw size={28} className="animate-spin text-accent mx-auto mb-3" />
          <p className="text-sm font-semibold text-navy-800">Loading audit records from PostgreSQL...</p>
          <p className="text-xs text-navy-400 mt-1">Fetching paginated activity events from backend</p>
        </div>
      ) : activities.length === 0 ? (
        <div className="bg-white border border-navy-200 rounded-xl p-10 shadow-[var(--shadow-card)]">
          <EmptyState
            icon={SearchX}
            title="No matching events found"
            message="No activity records match your current search terms and category filters. Try resetting the filters to view all logged events."
          />
          <div className="flex justify-center mt-4">
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-dark transition shadow-xs"
            >
              <RotateCcw size={14} />
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            {viewMode === 'timeline' ? (
              <ActivityTimeline
                activities={activities}
                onSelectActivity={setSelectedActivity}
              />
            ) : (
              <ActivityTable
                activities={activities}
                onSelectActivity={setSelectedActivity}
              />
            )}
          </div>

          {/* Server-Side Pagination Bar */}
          <div className="bg-white border border-navy-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[var(--shadow-card)] text-xs text-navy-700">
            <div>
              Showing <span className="font-semibold text-navy-900">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-semibold text-navy-900">
                {Math.min(page * pageSize, pagination.total)}
              </span>{' '}
              of <span className="font-semibold text-navy-900">{pagination.total}</span> events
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

      {/* Activity Details Drawer */}
      {selectedActivity && (
        <ActivityDrawer
          activity={selectedActivity}
          onClose={() => setSelectedActivity(null)}
        />
      )}
    </>
  );
}
