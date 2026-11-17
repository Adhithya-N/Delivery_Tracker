import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Navigation,
  ShieldCheck,
} from 'lucide-react';

export default function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // If already authenticated, redirect
  if (isAuthenticated) {
    navigate('/', { replace: true });
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter your confirmation.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await register(trimmedName, trimmedEmail, password);

      // Backend registration assigns OPERATIONS and does not return a token.
      // Redirect to login with clear success prompt.
      navigate('/login', {
        state: {
          successMessage:
            res?.message ||
            'Registration successful! Please sign in with your email and password.',
        },
      });
    } catch (err) {
      setErrorMsg(
        err.message || 'Registration failed. Please verify your details and retry.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-navy-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Background ambient gradient accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-accent/15 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-status-good/10 blur-3xl" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4">
        {/* Logo and Brand */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-accent to-accent-light flex items-center justify-center text-white shadow-lg shadow-accent/30 mb-3">
            <Navigation size={26} className="transform rotate-45" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">TrackFlow</h1>
          <p className="text-xs text-navy-400 mt-1">Operational Account Registration</p>
        </div>

        {/* Register Card */}
        <div className="bg-navy-800/90 backdrop-blur-md border border-navy-700/80 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-navy-700 pb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Create Account</h2>
              <p className="text-xs text-navy-400 mt-0.5">
                Join the fleet orchestration team
              </p>
            </div>
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent/15 text-accent-light border border-accent/30 text-[10px] font-semibold">
              <ShieldCheck size={12} />
              <span>OPERATIONS</span>
            </div>
          </div>

          {/* Role Disclosure Note */}
          <div className="bg-navy-900/60 border border-navy-700/60 rounded-xl p-3 text-[11px] text-navy-400 leading-relaxed">
            Public registrations are automatically provisioned with the <strong className="text-navy-200">OPERATIONS</strong> role
            for shipment management and live dispatch. Administrator privileges are granted by system administrators.
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="bg-status-danger-bg/10 border border-status-danger/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-status-danger font-medium">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div className="space-y-1.5">
              <label htmlFor="register-name" className="block text-xs font-semibold text-navy-200">
                Full Name <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="register-name"
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Dispatcher Name"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-navy-900/80 border border-navy-700 text-white placeholder:text-navy-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <label htmlFor="register-email" className="block text-xs font-semibold text-navy-200">
                Email Address <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="register-email"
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

            {/* Password */}
            <div className="space-y-1.5">
              <label htmlFor="register-password" className="block text-xs font-semibold text-navy-200">
                Password <span className="text-status-danger">*</span> (min 8 characters)
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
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

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <label htmlFor="register-confirm-password" className="block text-xs font-semibold text-navy-200">
                Confirm Password <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-400" />
                <input
                  id="register-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-navy-900/80 border border-navy-700 text-white placeholder:text-navy-500 focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent transition"
                />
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
                  <span>Creating account...</span>
                </>
              ) : (
                <span>Register Account</span>
              )}
            </button>
          </form>

          {/* Login Link */}
          <div className="pt-2 text-center border-t border-navy-700/60">
            <p className="text-xs text-navy-400">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-semibold text-accent hover:text-accent-light transition"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>

        <p className="text-[11px] text-center text-navy-500 mt-6">
          TrackFlow Enterprise Logistics &middot; Secure Dispatch Registration
        </p>
      </div>
    </div>
  );
}
