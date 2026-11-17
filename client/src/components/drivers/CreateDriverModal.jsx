import { useState, useEffect } from 'react';
import { X, UserPlus, AlertTriangle, User, Phone, FileBadge, MapPin, Calendar, RefreshCw } from 'lucide-react';
import { createDriver } from '../../services/driverApi';
import { adaptDriver } from '../../services/apiAdapters';

/**
 * Modal dialog for registering a new driver with POST /api/drivers.
 */
export default function CreateDriverModal({ isOpen, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    licenseNumber: '',
    baseCity: '',
    experience: '',
    status: 'AVAILABLE',
  });

  const [validationErrors, setValidationErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormData({
        name: '',
        phone: '',
        licenseNumber: '',
        baseCity: '',
        experience: '',
        status: 'AVAILABLE',
      });
      setValidationErrors({});
      setServerError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen && !isSubmitting) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  function handleChange(field, value) {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (validationErrors[field]) {
      setValidationErrors(prev => ({ ...prev, [field]: null }));
    }
    if (serverError) setServerError(null);
  }

  function validate() {
    const errors = {};
    if (!formData.name.trim()) {
      errors.name = 'Driver full name is required.';
    } else if (formData.name.length > 100) {
      errors.name = 'Name cannot exceed 100 characters.';
    }

    if (formData.phone.trim() && formData.phone.length > 30) {
      errors.phone = 'Phone cannot exceed 30 characters.';
    }

    if (formData.licenseNumber.trim() && formData.licenseNumber.length > 50) {
      errors.licenseNumber = 'License number cannot exceed 50 characters.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      setServerError(null);

      const payload = {
        name: formData.name.trim(),
        phone: formData.phone.trim() || undefined,
        licenseNumber: formData.licenseNumber.trim() || undefined,
        baseCity: formData.baseCity.trim() || undefined,
        experience: formData.experience.trim() || undefined,
        status: formData.status,
      };

      const res = await createDriver(payload);

      if (res?.data) {
        const adapted = adaptDriver(res.data);
        onSuccess(adapted, res.message || `Driver '${adapted.name}' created successfully.`);
        onClose();
      }
    } catch (err) {
      setServerError(err.message || 'Failed to create driver.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 bg-navy-950/50 backdrop-blur-xs z-50 transition-opacity"
        onClick={() => !isSubmitting && onClose()}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-driver-modal-title"
      >
        <div
          className="bg-white rounded-2xl max-w-lg w-full border border-navy-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-navy-900 text-white px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center text-accent">
                <UserPlus size={20} />
              </div>
              <div>
                <h2 id="create-driver-modal-title" className="text-base font-bold">
                  Register Fleet Driver
                </h2>
                <p className="text-xs text-navy-300">Add personnel profile to PostgreSQL database</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isSubmitting}
              className="text-navy-400 hover:text-white transition p-1.5 rounded-lg hover:bg-navy-800 disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X size={18} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {serverError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">Creation Error</p>
                  <p className="text-[11px] mt-0.5">{serverError}</p>
                </div>
              </div>
            )}

            {/* Name */}
            <div>
              <label htmlFor="driver-name-input" className="block text-xs font-semibold text-navy-700 mb-1">
                Full Name <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <User size={14} className="absolute left-3 top-2.5 text-navy-400" />
                <input
                  id="driver-name-input"
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => handleChange('name', e.target.value)}
                  placeholder="e.g. Marcus Vance"
                  maxLength={100}
                  disabled={isSubmitting}
                  className={`w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent ${
                    validationErrors.name ? 'border-red-500' : 'border-navy-200'
                  }`}
                />
              </div>
              {validationErrors.name && (
                <p className="text-[11px] text-red-600 mt-1">{validationErrors.name}</p>
              )}
            </div>

            {/* Phone & License */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="driver-phone-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="driver-phone-input"
                    type="text"
                    value={formData.phone}
                    onChange={e => handleChange('phone', e.target.value)}
                    placeholder="+1 (555) 234-5678"
                    maxLength={30}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="driver-license-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  DL License Number
                </label>
                <div className="relative">
                  <FileBadge size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="driver-license-input"
                    type="text"
                    value={formData.licenseNumber}
                    onChange={e => handleChange('licenseNumber', e.target.value)}
                    placeholder="DL-TX-98412"
                    maxLength={50}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Base City & Experience */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="driver-city-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Home Base Hub / City
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="driver-city-input"
                    type="text"
                    value={formData.baseCity}
                    onChange={e => handleChange('baseCity', e.target.value)}
                    placeholder="e.g. Chicago Hub, IL"
                    maxLength={100}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="driver-exp-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Experience
                </label>
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="driver-exp-input"
                    type="text"
                    value={formData.experience}
                    onChange={e => handleChange('experience', e.target.value)}
                    placeholder="e.g. 6 Years"
                    maxLength={50}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>
            </div>

            {/* Initial Status */}
            <div>
              <label htmlFor="driver-status-input" className="block text-xs font-semibold text-navy-700 mb-1">
                Initial Status
              </label>
              <select
                id="driver-status-input"
                value={formData.status}
                onChange={e => handleChange('status', e.target.value)}
                disabled={isSubmitting}
                className="w-full text-xs px-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent cursor-pointer"
              >
                <option value="AVAILABLE">Available</option>
                <option value="OFF_DUTY">Off Duty</option>
              </select>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-navy-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 border border-navy-200 text-navy-700 hover:bg-navy-50 rounded-lg text-xs font-semibold transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-accent hover:bg-accent-dark text-white rounded-lg text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Registering Driver...</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={14} />
                    <span>Register Driver</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
