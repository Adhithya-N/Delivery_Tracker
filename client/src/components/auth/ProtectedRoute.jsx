import { Navigate, useLocation, Outlet, Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { ShieldAlert, ArrowLeft, LogOut, Loader2 } from 'lucide-react';

/**
 * Route guard component for authenticated routes.
 *
 * @param {Object} props
 * @param {string[]} [props.allowedRoles] - Optional list of permitted roles (e.g. ['ADMIN'])
 * @param {React.ReactNode} [props.children] - Child elements, or uses <Outlet /> if omitted
 */
export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const location = useLocation();

  // 1. Wait for token verification to complete
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-navy-50 text-navy-600">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="animate-spin text-accent" size={36} />
          <p className="text-sm font-medium text-navy-700">Verifying TrackFlow session...</p>
        </div>
      </div>
    );
  }

  // 2. Redirect unauthenticated visitors to login with return intent
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 3. Check role-based permission if restricted
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-50 p-4">
        <div className="max-w-md w-full bg-white border border-status-danger/30 rounded-2xl p-6 sm:p-8 shadow-[var(--shadow-dropdown)] text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-status-danger-bg text-status-danger flex items-center justify-center">
            <ShieldAlert size={28} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-navy-900">Access Restricted</h2>
            <p className="text-xs text-navy-500 mt-1">
              Your account role (<span className="font-semibold text-navy-800">{user.role}</span>) does not have
              authorization to access this area.
            </p>
          </div>
          <div className="bg-navy-50 rounded-lg p-3 text-xs text-navy-600 font-mono">
            Required role: {allowedRoles.join(' or ')}
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
            <Link
              to="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-navy-700 bg-navy-100 hover:bg-navy-200 rounded-lg transition"
            >
              <ArrowLeft size={14} /> Back to Overview
            </Link>
            <button
              onClick={() => logout()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-status-danger bg-status-danger-bg hover:bg-red-100 rounded-lg transition"
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Render protected view
  return children ? children : <Outlet />;
}
