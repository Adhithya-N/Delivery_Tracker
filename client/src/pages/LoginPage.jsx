import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Navigation,
} from 'lucide-react';

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Redirect destination after login
  const from = location.state?.from?.pathname || '/';
  const initialSuccess = location.state?.successMessage || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState(initialSuccess);

  // If already authenticated, redirect
  if (isAuthenticated) {
    navigate(from, { replace: true });
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    try {
      setIsSubmitting(true);
      await login(trimmedEmail, password);
      // Navigation happens automatically once isAuthenticated updates, or explicitly:
      navigate(from, { replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-navy-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Background ambient gradient accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-accent/15 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-status-good/10 blur-3xl" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
        {/* Logo and Brand */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-accent to-accent-light flex items-center justify-center text-white shadow-lg shadow-accent/30 mb-3">
            <Navigation size={26} className="transform rotate-45" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">TrackFlow</h1>
          <p className="text-xs text-navy-400 mt-1">Logistics & Fleet Orchestration Platform</p>
        </div>

        {/* Login Card */}
        <div className="bg-navy-800/90 backdrop-blur-md border border-navy-700/80 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-navy-700 pb-4">
            <h2 className="text-lg font-bold text-white">Sign In</h2>
            <p className="text-xs text-navy-400 mt-0.5">
              Enter your credentials to access operations & dispatch
            </p>
          </div>

          {/* Success Banner (e.g. from registration redirect) */}
          {successMsg && (
            <div className="bg-status-good-bg/10 border border-status-good/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-status-good font-medium">
              <CheckCircle2 size={16} className="flex-shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="bg-status-danger-bg/10 border border-status-danger/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-status-danger font-medium">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Field */}
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-semibold text-navy-200">
                Email Address
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@trackflow.local"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-navy-900/80 border border-navy-700 text-white placeholder:text-navy-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-semibold text-navy-200">
                Password
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-9 pr-10 py-2.5 text-xs rounded-xl bg-navy-900/80 border border-navy-700 text-white placeholder:text-navy-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-200 transition"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-accent hover:bg-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/50 transition shadow-md shadow-accent/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </button>
          </form>

          {/* Registration Link */}
          <div className="pt-2 text-center border-t border-navy-700/60">
            <p className="text-xs text-navy-400">
              Need access?{' '}
              <Link
                to="/register"
                className="font-semibold text-accent hover:text-accent-light transition"
              >
                Register as Operations Dispatcher
              </Link>
            </p>
          </div>
        </div>

        {/* Security badge footer */}
        <p className="text-[11px] text-center text-navy-500 mt-6">
          TrackFlow Enterprise Logistics &middot; Role-based access control enabled
        </p>
      </div>
    </div>
  );
}
