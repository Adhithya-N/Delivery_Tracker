import { Link } from 'react-router-dom';
import { Home, AlertCircle } from 'lucide-react';

/**
 * 404 — page not found.
 */
export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="w-16 h-16 rounded-full bg-status-danger-bg flex items-center justify-center mb-6">
        <AlertCircle size={32} className="text-status-danger" />
      </div>
      <h1 className="text-4xl font-bold text-navy-900 mb-2">404</h1>
      <p className="text-lg text-navy-600 mb-6">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent text-white text-sm font-medium rounded-lg hover:bg-accent-dark transition"
      >
        <Home size={16} />
        Back to Overview
      </Link>
    </div>
  );
}
