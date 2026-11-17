import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Search, Bell, User, LogOut, ChevronDown, Package, Users as UsersIcon, Truck, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { usePreferences } from '../../hooks/usePreferences';
import { useNotificationState } from '../../hooks/useNotificationState';
import { useSocket } from '../../context/SocketContext';
import { timeAgo, getInitials } from '../../utils/helpers';
import { getShipments } from '../../services/shipmentApi';
import { getDrivers } from '../../services/driverApi';
import { getVehicles } from '../../services/vehicleApi';
import { getActivities } from '../../services/activityApi';
import { adaptShipment, adaptDriver, adaptVehicle, adaptActivity } from '../../services/apiAdapters';

/**
 * Top bar: hamburger (mobile), page title, global search, notifications, user menu.
 * Global search & Notifications are powered directly by PostgreSQL backend REST APIs.
 */
export default function TopBar({ title, onMenuClick }) {
  const { isRead, markAsRead, markAllAsRead } = useNotificationState();
  const { user: authUser, logout, isLoading: authLoading, isAuthenticated } = useAuth();
  const { connectionStatus } = useSocket();
  const navigate = useNavigate();

  // Use authoritative authenticated user session
  const displayName = authUser?.name || (authLoading ? 'Loading...' : 'Guest User');
  const displayRole =
    authUser?.role === 'ADMIN'
      ? 'Admin'
      : authUser?.role === 'OPERATIONS'
      ? 'Operations'
      : authUser?.role || 'User';
  const displayEmail = authUser?.email || '';
  const initials = authUser?.name ? getInitials(authUser.name) : (authLoading ? '...' : 'U');
  const shortName = authUser?.name ? authUser.name.split(' ')[0] : (authLoading ? '...' : 'User');

  const { notifications: prefNotifications } = usePreferences();
  const notificationsConfig = prefNotifications || {
    shipmentUpdates: true,
    dispatchAssignments: true,
    vehicleAlerts: true,
  };

  async function handleLogout() {
    setUserOpen(false);
    try {
      await logout();
    } catch {
      // Local credentials cleared regardless of server response
    } finally {
      navigate('/login', { replace: true });
    }
  }

  // ─── Backend-Powered Global Search ───
  const [searchTerm, setSearchTerm] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [searchResults, setSearchResults] = useState({ shipments: [], drivers: [], vehicles: [] });
  const searchRef = useRef(null);
  const searchRequestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2 || !isAuthenticated) {
      setSearchResults({ shipments: [], drivers: [], vehicles: [] });
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    const currentRequestId = ++searchRequestIdRef.current;
    setSearchLoading(true);
    setSearchError(null);

    const timer = setTimeout(async () => {
      try {
        const [shipmentsRes, driversRes, vehiclesRes] = await Promise.allSettled([
          getShipments({ search: trimmed, limit: 5 }),
          getDrivers({ search: trimmed, limit: 5 }),
          getVehicles({ search: trimmed, limit: 5 }),
        ]);

        // Ignore stale responses if user typed something newer
        if (currentRequestId !== searchRequestIdRef.current) return;

        const shipments =
          shipmentsRes.status === 'fulfilled' && Array.isArray(shipmentsRes.value?.data)
            ? shipmentsRes.value.data.map(adaptShipment)
            : [];

        const drivers =
          driversRes.status === 'fulfilled' && Array.isArray(driversRes.value?.data)
            ? driversRes.value.data.map(adaptDriver)
            : [];

        const vehicles =
          vehiclesRes.status === 'fulfilled' && Array.isArray(vehiclesRes.value?.data)
            ? vehiclesRes.value.data.map(adaptVehicle)
            : [];

        if (
          shipmentsRes.status === 'rejected' &&
          driversRes.status === 'rejected' &&
          vehiclesRes.status === 'rejected'
        ) {
          setSearchError('Search failed. Please check network connection.');
        }

        setSearchResults({ shipments, drivers, vehicles });
      } catch (err) {
        if (currentRequestId === searchRequestIdRef.current) {
          setSearchError(err.message || 'Search failed');
        }
      } finally {
        if (currentRequestId === searchRequestIdRef.current) {
          setSearchLoading(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm, isAuthenticated]);

  const hasResults =
    searchResults.shipments.length > 0 ||
    searchResults.drivers.length > 0 ||
    searchResults.vehicles.length > 0;

  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // ─── Live Activity Notifications Feed ───
  const [notiOpen, setNotiOpen] = useState(false);
  const [activities, setActivities] = useState([]);
  const [notiLoading, setNotiLoading] = useState(false);
  const [notiError, setNotiError] = useState(null);
  const notiRef = useRef(null);

  const fetchLiveActivities = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setNotiLoading(true);
      setNotiError(null);
      const res = await getActivities({ limit: 12, sort: 'desc' });
      if (res?.data && Array.isArray(res.data)) {
        setActivities(res.data.map(adaptActivity));
      }
    } catch (err) {
      setNotiError(err.message || 'Failed to retrieve notifications');
    } finally {
      setNotiLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchLiveActivities();
  }, [fetchLiveActivities]);

  const handleToggleNotifications = () => {
    const nextState = !notiOpen;
    setNotiOpen(nextState);
    if (nextState) {
      fetchLiveActivities();
    }
  };

  const allowedActivities = activities.filter(a => {
    if (a.type === 'driver_assigned') return notificationsConfig.dispatchAssignments;
    if (a.type === 'vehicle_alert') return notificationsConfig.vehicleAlerts;
    if (['shipment_created', 'status_change', 'delivery_completed'].includes(a.type) || a.shipmentId) {
      return notificationsConfig.shipmentUpdates;
    }
    return true;
  });

  const unreadCount = allowedActivities.filter(a => !isRead(a.id)).length;

  useEffect(() => {
    function handleClick(e) {
      if (notiRef.current && !notiRef.current.contains(e.target)) {
        setNotiOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // ─── User menu ───
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (userRef.current && !userRef.current.contains(e.target)) {
        setUserOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  function handleSearchSelect(type) {
    setSearchOpen(false);
    setSearchTerm('');
    if (type === 'shipment') navigate('/shipments');
    else if (type === 'driver') navigate('/drivers');
    else if (type === 'vehicle') navigate('/vehicles');
  }

  return (
    <header className="topbar">
      {/* Mobile hamburger */}
      <button
        onClick={onMenuClick}
        className="md:hidden p-2 text-navy-600 hover:text-navy-900 transition"
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>

      {/* Page title */}
      <h2 className="text-lg font-semibold text-navy-900 hidden sm:block">{title}</h2>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Global search */}
      <div className="relative hidden sm:block" ref={searchRef}>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
          <input
            id="global-search"
            type="text"
            value={searchTerm}
            onChange={e => { setSearchTerm(e.target.value); setSearchOpen(true); }}
            onFocus={() => searchTerm.trim().length >= 2 && setSearchOpen(true)}
            placeholder="Search shipments, drivers, vehicles..."
            className="w-64 pl-9 pr-3 py-2 text-sm border border-navy-200 rounded-lg bg-navy-50 text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
          />
        </div>

        {/* Search dropdown */}
        {searchOpen && searchTerm.trim().length >= 2 && (
          <div className="dropdown left-0 right-auto min-w-[320px]">
            <div className="p-2">
              {searchLoading ? (
                <div className="flex items-center justify-center py-4 text-xs text-navy-500 gap-2">
                  <Loader2 size={14} className="animate-spin text-accent" />
                  <span>Searching database...</span>
                </div>
              ) : searchError ? (
                <p className="text-xs text-status-danger text-center py-3">{searchError}</p>
              ) : !hasResults ? (
                <p className="text-sm text-navy-500 text-center py-4">No results for &ldquo;{searchTerm}&rdquo;</p>
              ) : (
                <>
                  {searchResults.shipments.length > 0 && (
                    <div className="mb-2">
                      <p className="text-xs font-semibold text-navy-500 uppercase px-3 py-1.5 flex items-center gap-1.5">
                        <Package size={12} /> Shipments
                      </p>
                      {searchResults.shipments.map(s => (
                        <button
                          key={s.id}
                          onClick={() => handleSearchSelect('shipment', s)}
                          className="w-full text-left px-3 py-2 text-sm text-navy-700 hover:bg-navy-50 rounded-lg transition flex justify-between"
                        >
                          <span className="font-medium">{s.id}</span>
                          <span className="text-navy-500">{s.origin} → {s.destination}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.drivers.length > 0 && (
                    <div className="mb-2">
                      <p className="text-xs font-semibold text-navy-500 uppercase px-3 py-1.5 flex items-center gap-1.5">
                        <UsersIcon size={12} /> Drivers
                      </p>
                      {searchResults.drivers.map(d => (
                        <button
                          key={d.id}
                          onClick={() => handleSearchSelect('driver', d)}
                          className="w-full text-left px-3 py-2 text-sm text-navy-700 hover:bg-navy-50 rounded-lg transition flex justify-between"
                        >
                          <span className="font-medium">{d.name}</span>
                          <span className="text-navy-500">{d.id}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.vehicles.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-navy-500 uppercase px-3 py-1.5 flex items-center gap-1.5">
                        <Truck size={12} /> Vehicles
                      </p>
                      {searchResults.vehicles.map(v => (
                        <button
                          key={v.id}
                          onClick={() => handleSearchSelect('vehicle', v)}
                          className="w-full text-left px-3 py-2 text-sm text-navy-700 hover:bg-navy-50 rounded-lg transition flex justify-between"
                        >
                          <span className="font-medium">{v.regNumber || v.registrationNumber}</span>
                          <span className="text-navy-500">{v.type}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Real-Time Connection Indicator */}
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border bg-navy-50/80 border-navy-200/80 transition select-none"
        title={`Socket.IO Real-Time Feed: ${
          connectionStatus === 'connected'
            ? 'Connected (Authenticated)'
            : connectionStatus === 'connecting'
            ? 'Connecting...'
            : 'Offline'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            connectionStatus === 'connected'
              ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)] animate-pulse'
              : connectionStatus === 'connecting'
              ? 'bg-amber-400 animate-ping'
              : 'bg-navy-300'
          }`}
        />
        <span
          className={`text-[11px] font-semibold hidden sm:inline ${
            connectionStatus === 'connected'
              ? 'text-emerald-700'
              : connectionStatus === 'connecting'
              ? 'text-amber-700'
              : 'text-navy-400'
          }`}
        >
          {connectionStatus === 'connected' ? 'Live' : connectionStatus === 'connecting' ? 'Syncing' : 'Offline'}
        </span>
      </div>

      {/* Notification bell */}
      <div className="relative" ref={notiRef}>
        <button
          onClick={handleToggleNotifications}
          className="relative p-2 text-navy-500 hover:text-navy-900 transition"
          aria-label={`Notifications, ${unreadCount} unread`}
          id="notification-bell"
        >
          <Bell size={20} />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 bg-status-danger text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {notiOpen && (
          <div className="dropdown w-[360px]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-navy-100">
              <h3 className="text-sm font-semibold text-navy-900">Notifications</h3>
              {unreadCount > 0 && (
                <button
                  onClick={() => markAllAsRead(allowedActivities.map(a => a.id))}
                  className="text-xs text-accent hover:text-accent-dark font-medium transition"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notiLoading && activities.length === 0 ? (
                <div className="flex items-center justify-center py-6 text-xs text-navy-500 gap-2">
                  <Loader2 size={14} className="animate-spin text-accent" />
                  <span>Loading notifications...</span>
                </div>
              ) : notiError && activities.length === 0 ? (
                <div className="p-4 text-center text-xs text-status-danger">{notiError}</div>
              ) : allowedActivities.length === 0 ? (
                <div className="p-4 text-center text-xs text-navy-400 italic">
                  No notifications matching active notification preferences.
                </div>
              ) : (
                allowedActivities.slice(0, 8).map(a => {
                  const itemIsRead = isRead(a.id);
                  return (
                    <div
                      key={a.id}
                      className={`px-4 py-3 border-b border-navy-50 hover:bg-navy-50 transition cursor-pointer ${!itemIsRead ? 'bg-accent-50/50' : ''}`}
                      onClick={() => markAsRead(a.id)}
                    >
                      <p className={`text-sm ${!itemIsRead ? 'text-navy-900 font-medium' : 'text-navy-600'}`}>{a.message || a.description}</p>
                      <p className="text-xs text-navy-400 mt-1">{timeAgo(a.timestamp || a.createdAt)}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* User menu */}
      <div className="relative" ref={userRef}>
        <button
          onClick={() => setUserOpen(!userOpen)}
          className="flex items-center gap-2 p-1.5 hover:bg-navy-100 rounded-lg transition"
          id="user-menu-button"
          aria-label="User menu"
        >
          <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-white text-sm font-semibold">
            {initials}
          </div>
          <span className="text-sm font-medium text-navy-700 hidden lg:block">{shortName}</span>
          <ChevronDown size={14} className="text-navy-400 hidden lg:block" />
        </button>

        {userOpen && (
          <div className="dropdown min-w-[200px]">
            <div className="p-2">
              <div className="px-3 py-2 border-b border-navy-100 mb-1">
                <p className="text-sm font-semibold text-navy-900 truncate">{displayName}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-sm bg-accent-50 text-accent uppercase">
                    {displayRole}
                  </span>
                </div>
                {displayEmail && (
                  <p className="text-[11px] text-navy-400 font-mono truncate mt-1">{displayEmail}</p>
                )}
              </div>
              <button
                onClick={() => {
                  setUserOpen(false);
                  navigate('/settings');
                }}
                className="w-full text-left px-3 py-2 text-sm text-navy-700 hover:bg-navy-50 rounded-lg transition flex items-center gap-2"
              >
                <User size={14} /> Profile & Settings
              </button>
              <button
                onClick={handleLogout}
                className="w-full text-left px-3 py-2 text-sm text-status-danger hover:bg-status-danger-bg/60 rounded-lg transition flex items-center gap-2"
              >
                <LogOut size={14} /> Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
