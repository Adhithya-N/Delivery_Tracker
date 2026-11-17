import { NavLink, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import {
  LayoutDashboard,
  Package,
  Send,
  Users,
  Truck,
  Activity,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getInitials } from '../../utils/helpers';

const navItems = [
  { to: '/',              label: 'Overview',      icon: LayoutDashboard },
  { to: '/shipments',     label: 'Shipments',     icon: Package },
  { to: '/dispatch',      label: 'Dispatch',      icon: Send },
  { to: '/drivers',       label: 'Drivers',       icon: Users },
  { to: '/vehicles',      label: 'Vehicles',      icon: Truck },
  { to: '/activity',      label: 'Activity Log',  icon: Activity },
  { to: '/settings',      label: 'Settings',      icon: Settings },
];

/**
 * Sidebar navigation.
 * On mobile (<768px), rendered as a drawer that closes on Esc and route change.
 */
export default function Sidebar({ isOpen, onClose }) {
  const { user: authUser, isLoading: authLoading } = useAuth();
  const location = useLocation();

  const displayName = authUser?.name || (authLoading ? 'Loading...' : 'Guest User');
  const rawRole = authUser?.role || 'OPERATIONS';
  const displayRole = rawRole === 'ADMIN' ? 'Administrator' : rawRole === 'OPERATIONS' ? 'Operations' : rawRole;
  const initials = authUser?.name ? getInitials(authUser.name) : (authLoading ? '...' : 'TF');

  // Close sidebar on route change (mobile)
  useEffect(() => {
    onClose();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close on Escape key
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKey);
      return () => window.removeEventListener('keydown', handleKey);
    }
  }, [isOpen, onClose]);

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="sidebar-overlay md:hidden"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={`sidebar ${isOpen ? 'open' : ''} md:translate-x-0 md:static`}
        role="navigation"
        aria-label="Main navigation"
      >
        {/* Logo */}
        <div className="px-5 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
              <Package size={18} className="text-white" />
            </div>
            <span className="text-lg font-bold text-white tracking-tight">TrackFlow</span>
          </div>
          <button
            onClick={onClose}
            className="md:hidden text-navy-400 hover:text-white transition"
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Demo banner */}
        <div className="px-4 mb-4">
          <div className="demo-banner">Demo environment, simulated data</div>
        </div>

        {/* Nav links */}
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'active' : ''}`
              }
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Authenticated user profile card */}
        <div className="px-4 py-4 border-t border-navy-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-navy-700 flex items-center justify-center text-sm font-semibold text-navy-300">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-navy-200 truncate">{displayName}</p>
              <p className="text-xs text-navy-500 truncate">{displayRole}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
