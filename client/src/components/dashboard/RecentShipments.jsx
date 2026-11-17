import { useState, useEffect, useMemo, useCallback } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { getShipments } from '../../services/shipmentApi';
import { adaptShipment, toBackendShipmentStatus } from '../../services/apiAdapters';
import { timeAgo } from '../../utils/helpers';
import StatusBadge from '../ui/StatusBadge';
import SearchInput from '../ui/SearchInput';
import DataTable from '../ui/DataTable';

const statusOptions = ['all', 'Created', 'Assigned', 'In Transit', 'Delayed', 'Delivered'];

/**
 * Recent shipments table with search and status filter.
 * Connected directly to PostgreSQL backend REST API via getShipments().
 * Clicking a row calls onSelectShipment to open the live ShipmentDrawer.
 */
export default function RecentShipments({ onSelectShipment, refreshTrigger }) {
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');

  // Debounce search input by 300ms to avoid duplicate API requests
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch live shipments from backend
  const fetchRecentShipments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const backendStatus = toBackendShipmentStatus(status);

      const res = await getShipments({
        page: 1,
        limit: 10,
        status: backendStatus,
        search: debouncedSearch,
      });

      if (res?.data) {
        const adaptedList = res.data.map(adaptShipment);
        setShipments(adaptedList);
      } else {
        setShipments([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load recent shipments from server.');
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, [status, debouncedSearch]);

  useEffect(() => {
    fetchRecentShipments();
  }, [fetchRecentShipments, refreshTrigger]);

  // Sort by most recently updated
  const sorted = useMemo(
    () => [...shipments].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)),
    [shipments]
  );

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
      key: 'origin',
      label: 'Origin',
      render: row => <span className="text-navy-800 text-xs font-medium">{row.origin}</span>,
    },
    {
      key: 'destination',
      label: 'Destination',
      render: row => <span className="text-navy-800 text-xs font-medium">{row.destination}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: row => <StatusBadge status={row.status} />,
    },
    {
      key: 'driver',
      label: 'Driver',
      render: row => {
        const driverName = row.driver?.name;
        return driverName ? (
          <span className="text-navy-800 font-medium text-xs">{driverName}</span>
        ) : (
          <span className="text-navy-400 italic text-xs">Unassigned</span>
        );
      },
    },
    {
      key: 'updatedAt',
      label: 'Last Update',
      render: row => (
        <span className="text-navy-500 text-xs">
          {timeAgo(row.updatedAt || row.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="bg-white border border-navy-200 rounded-xl shadow-[var(--shadow-card)]">
      <div className="p-4 border-b border-navy-100 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-navy-900 flex-shrink-0">Recent Shipments</h3>
          {loading && (
            <RefreshCw size={13} className="animate-spin text-accent" title="Syncing live shipments..." />
          )}
        </div>
        <div className="flex-1" />
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <select
            id="shipment-status-filter"
            value={status}
            onChange={e => setStatus(e.target.value)}
            className="px-3 py-2 text-sm border border-navy-200 rounded-lg bg-white text-navy-700 focus:outline-none focus:ring-2 focus:ring-accent transition"
          >
            {statusOptions.map(s => (
              <option key={s} value={s}>{s === 'all' ? 'All Statuses' : s}</option>
            ))}
          </select>
          <div className="w-full sm:w-56">
            <SearchInput
              id="shipment-search"
              value={search}
              onChange={setSearch}
              placeholder="Search shipments..."
            />
          </div>
        </div>
      </div>

      {error ? (
        <div className="p-4 bg-red-50 border-b border-red-200 text-xs text-status-danger flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="flex-shrink-0" />
            <span>Failed to load live shipments: {error}</span>
          </div>
          <button
            onClick={fetchRecentShipments}
            className="px-2.5 py-1 bg-status-danger text-white rounded text-xs font-semibold hover:bg-status-danger/90 transition shadow-xs"
          >
            Retry
          </button>
        </div>
      ) : loading && shipments.length === 0 ? (
        <div className="py-12 text-center text-navy-500 text-sm">
          <RefreshCw size={24} className="animate-spin text-accent mx-auto mb-2" />
          <p className="font-semibold text-navy-800 text-xs">Loading live shipments from backend...</p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={sorted}
          onRowClick={onSelectShipment}
          emptyMessage="No shipments match your search or filter."
        />
      )}
    </div>
  );
}
