import { useState, useEffect } from 'react';
import { X, Truck, AlertTriangle, PlusCircle, Scale, Fuel, MapPin, RefreshCw, FileText } from 'lucide-react';
import { createVehicle } from '../../services/vehicleApi';
import { adaptVehicle } from '../../services/apiAdapters';

/**
 * Modal dialog for registering a new vehicle via POST /api/vehicles.
 */
export default function CreateVehicleModal({ isOpen, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    registrationNumber: '',
    type: 'Semi Truck',
    capacity: '',
    fuelLevel: 85,
    currentLocation: '',
    status: 'AVAILABLE',
    notes: '',
  });

  const [validationErrors, setValidationErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormData({
        registrationNumber: '',
        type: 'Semi Truck',
        capacity: '',
        fuelLevel: 85,
        currentLocation: '',
        status: 'AVAILABLE',
        notes: '',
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
    if (!formData.registrationNumber.trim()) {
      errors.registrationNumber = 'Registration plate number is required.';
    } else if (formData.registrationNumber.trim().length < 3) {
      errors.registrationNumber = 'Registration must be at least 3 characters.';
    } else if (formData.registrationNumber.trim().length > 50) {
      errors.registrationNumber = 'Registration cannot exceed 50 characters.';
    }

    if (!formData.type.trim()) {
      errors.type = 'Vehicle type is required.';
    }

    if (formData.capacity.trim() && formData.capacity.length > 50) {
      errors.capacity = 'Capacity cannot exceed 50 characters.';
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
        registrationNumber: formData.registrationNumber.trim().toUpperCase(),
        type: formData.type.trim(),
        capacity: formData.capacity.trim() || undefined,
        fuelLevel: Number(formData.fuelLevel) || 75,
        currentLocation: formData.currentLocation.trim() || undefined,
        status: formData.status,
        notes: formData.notes.trim() || undefined,
      };

      const res = await createVehicle(payload);

      if (res?.data) {
        const adapted = adaptVehicle(res.data);
        onSuccess(adapted, res.message || `Vehicle '${adapted.regNumber}' registered successfully.`);
        onClose();
      }
    } catch (err) {
      setServerError(err.message || 'Failed to create vehicle.');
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
        aria-labelledby="create-vehicle-modal-title"
      >
        <div
          className="bg-white rounded-2xl max-w-lg w-full border border-navy-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-navy-900 text-white px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center text-accent">
                <PlusCircle size={20} />
              </div>
              <div>
                <h2 id="create-vehicle-modal-title" className="text-base font-bold">
                  Register Fleet Vehicle
                </h2>
                <p className="text-xs text-navy-300">Add vehicle registry entry to PostgreSQL database</p>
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

            {/* Registration Number & Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vehicle-reg-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Registration Plate <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <Truck size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="vehicle-reg-input"
                    type="text"
                    required
                    value={formData.registrationNumber}
                    onChange={e => handleChange('registrationNumber', e.target.value)}
                    placeholder="e.g. TRK-IL-981"
                    maxLength={50}
                    disabled={isSubmitting}
                    className={`w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent font-mono uppercase ${
                      validationErrors.registrationNumber ? 'border-red-500' : 'border-navy-200'
                    }`}
                  />
                </div>
                {validationErrors.registrationNumber && (
                  <p className="text-[11px] text-red-600 mt-1">{validationErrors.registrationNumber}</p>
                )}
              </div>

              <div>
                <label htmlFor="vehicle-type-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Vehicle Type <span className="text-status-danger">*</span>
                </label>
                <select
                  id="vehicle-type-input"
                  value={formData.type}
                  onChange={e => handleChange('type', e.target.value)}
                  disabled={isSubmitting}
                  className="w-full text-xs px-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent cursor-pointer"
                >
                  <option value="Semi Truck">Semi Truck</option>
                  <option value="Box Truck">Box Truck</option>
                  <option value="Cargo Van">Cargo Van</option>
                  <option value="Flatbed Trailer">Flatbed Trailer</option>
                  <option value="Refrigerated Van">Refrigerated Van</option>
                </select>
              </div>
            </div>

            {/* Capacity & Fuel Level */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vehicle-capacity-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Payload Capacity
                </label>
                <div className="relative">
                  <Scale size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="vehicle-capacity-input"
                    type="text"
                    value={formData.capacity}
                    onChange={e => handleChange('capacity', e.target.value)}
                    placeholder="e.g. 10 Ton, 4000 kg"
                    maxLength={50}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="vehicle-fuel-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Fuel Level ({formData.fuelLevel}%)
                </label>
                <div className="relative">
                  <Fuel size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="vehicle-fuel-input"
                    type="number"
                    min="0"
                    max="100"
                    value={formData.fuelLevel}
                    onChange={e => handleChange('fuelLevel', e.target.value)}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>
            </div>

            {/* Current Location & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vehicle-location-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Current Hub Location
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="vehicle-location-input"
                    type="text"
                    value={formData.currentLocation}
                    onChange={e => handleChange('currentLocation', e.target.value)}
                    placeholder="e.g. Chicago Central Yard, IL"
                    maxLength={100}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="vehicle-status-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Operational Status
                </label>
                <select
                  id="vehicle-status-input"
                  value={formData.status}
                  onChange={e => handleChange('status', e.target.value)}
                  disabled={isSubmitting}
                  className="w-full text-xs px-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent cursor-pointer"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="OFF_DUTY">Off Duty</option>
                </select>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label htmlFor="vehicle-notes-input" className="block text-xs font-semibold text-navy-700 mb-1">
                Maintenance Notes / Fleet Details
              </label>
              <div className="relative">
                <FileText size={14} className="absolute left-3 top-2.5 text-navy-400" />
                <input
                  id="vehicle-notes-input"
                  type="text"
                  value={formData.notes}
                  onChange={e => handleChange('notes', e.target.value)}
                  placeholder="e.g. Scheduled for routine 50k mi brake service"
                  maxLength={255}
                  disabled={isSubmitting}
                  className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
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
                    <span>Registering Vehicle...</span>
                  </>
                ) : (
                  <>
                    <Truck size={14} />
                    <span>Register Vehicle</span>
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
