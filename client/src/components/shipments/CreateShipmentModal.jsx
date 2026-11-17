import { useState, useEffect } from 'react';
import { X, PlusCircle, AlertTriangle, CheckCircle, Package, MapPin, Scale, Calendar, RefreshCw } from 'lucide-react';
import { createShipment } from '../../services/shipmentApi';
import { adaptShipment } from '../../services/apiAdapters';

/**
 * Modal dialog for registering a new shipment with the backend API.
 * Validates inputs against backend schema rules and handles server responses.
 */
export default function CreateShipmentModal({ isOpen, onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    origin: '',
    destination: '',
    trackingNumber: '',
    priority: 'MEDIUM',
    weight: '',
    estimatedDelivery: '',
  });

  const [validationErrors, setValidationErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormData({
        origin: '',
        destination: '',
        trackingNumber: '',
        priority: 'MEDIUM',
        weight: '',
        estimatedDelivery: '',
      });
      setValidationErrors({});
      setServerError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        onClose();
      }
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
    if (!formData.origin.trim()) {
      errors.origin = 'Origin location is required.';
    } else if (formData.origin.length > 150) {
      errors.origin = 'Origin cannot exceed 150 characters.';
    }

    if (!formData.destination.trim()) {
      errors.destination = 'Destination location is required.';
    } else if (formData.destination.length > 150) {
      errors.destination = 'Destination cannot exceed 150 characters.';
    }

    if (formData.trackingNumber.trim()) {
      if (formData.trackingNumber.trim().length < 3) {
        errors.trackingNumber = 'Tracking number must be at least 3 characters.';
      } else if (formData.trackingNumber.trim().length > 50) {
        errors.trackingNumber = 'Tracking number cannot exceed 50 characters.';
      }
    }

    if (formData.weight.trim() && formData.weight.length > 50) {
      errors.weight = 'Weight description cannot exceed 50 characters.';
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
        origin: formData.origin.trim(),
        destination: formData.destination.trim(),
        trackingNumber: formData.trackingNumber.trim() ? formData.trackingNumber.trim() : undefined,
        priority: formData.priority,
        weight: formData.weight.trim() ? formData.weight.trim() : undefined,
        estimatedDelivery: formData.estimatedDelivery ? new Date(formData.estimatedDelivery).toISOString() : undefined,
        actor: 'Dispatcher',
      };

      const response = await createShipment(payload);

      if (response?.data) {
        const adapted = adaptShipment(response.data);
        onSuccess(adapted, response.message || 'Shipment created successfully.');
        onClose();
      }
    } catch (err) {
      // Backend conflict (409) or validation failure (400)
      setServerError(err.message || 'Failed to create shipment. Please review inputs and try again.');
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
        aria-labelledby="create-shipment-modal-title"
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
                <h2 id="create-shipment-modal-title" className="text-base font-bold">
                  Create New Shipment
                </h2>
                <p className="text-xs text-navy-300">Register new freight route in PostgreSQL backend</p>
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
            {/* Server Error Alert */}
            {serverError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">Creation Error</p>
                  <p className="text-[11px] mt-0.5">{serverError}</p>
                </div>
              </div>
            )}

            {/* Route Group: Origin & Destination */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="shipment-origin-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Origin Dispatch Point <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="shipment-origin-input"
                    type="text"
                    required
                    value={formData.origin}
                    onChange={e => handleChange('origin', e.target.value)}
                    placeholder="e.g. Chicago Hub, IL"
                    maxLength={150}
                    disabled={isSubmitting}
                    className={`w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent ${
                      validationErrors.origin ? 'border-red-500' : 'border-navy-200'
                    }`}
                  />
                </div>
                {validationErrors.origin && (
                  <p className="text-[11px] text-red-600 mt-1">{validationErrors.origin}</p>
                )}
              </div>

              <div>
                <label htmlFor="shipment-destination-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Destination Location <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-2.5 text-status-good" />
                  <input
                    id="shipment-destination-input"
                    type="text"
                    required
                    value={formData.destination}
                    onChange={e => handleChange('destination', e.target.value)}
                    placeholder="e.g. Denver Logistics, CO"
                    maxLength={150}
                    disabled={isSubmitting}
                    className={`w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent ${
                      validationErrors.destination ? 'border-red-500' : 'border-navy-200'
                    }`}
                  />
                </div>
                {validationErrors.destination && (
                  <p className="text-[11px] text-red-600 mt-1">{validationErrors.destination}</p>
                )}
              </div>
            </div>

            {/* Tracking Number & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="shipment-tracking-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Tracking Number <span className="text-navy-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="shipment-tracking-input"
                  type="text"
                  value={formData.trackingNumber}
                  onChange={e => handleChange('trackingNumber', e.target.value)}
                  placeholder="Leave empty for auto TRK-XXXX"
                  maxLength={50}
                  disabled={isSubmitting}
                  className={`w-full text-xs px-3 py-2 bg-navy-50/50 border rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent font-mono ${
                    validationErrors.trackingNumber ? 'border-red-500' : 'border-navy-200'
                  }`}
                />
                {validationErrors.trackingNumber && (
                  <p className="text-[11px] text-red-600 mt-1">{validationErrors.trackingNumber}</p>
                )}
              </div>

              <div>
                <label htmlFor="shipment-priority-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Priority
                </label>
                <select
                  id="shipment-priority-input"
                  value={formData.priority}
                  onChange={e => handleChange('priority', e.target.value)}
                  disabled={isSubmitting}
                  className="w-full text-xs px-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent cursor-pointer"
                >
                  <option value="LOW">Low Priority</option>
                  <option value="MEDIUM">Medium Priority</option>
                  <option value="HIGH">High Priority</option>
                </select>
              </div>
            </div>

            {/* Cargo Weight & Estimated Delivery */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="shipment-weight-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Cargo Weight <span className="text-navy-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Scale size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="shipment-weight-input"
                    type="text"
                    value={formData.weight}
                    onChange={e => handleChange('weight', e.target.value)}
                    placeholder="e.g. 850 kg"
                    maxLength={50}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="shipment-eta-input" className="block text-xs font-semibold text-navy-700 mb-1">
                  Estimated Delivery <span className="text-navy-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Calendar size={14} className="absolute left-3 top-2.5 text-navy-400" />
                  <input
                    id="shipment-eta-input"
                    type="date"
                    value={formData.estimatedDelivery}
                    onChange={e => handleChange('estimatedDelivery', e.target.value)}
                    disabled={isSubmitting}
                    className="w-full text-xs pl-8 pr-3 py-2 bg-navy-50/50 border border-navy-200 rounded-lg text-navy-900 focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              </div>
            </div>

            {/* Modal Actions */}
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
                    <span>Saving to Database...</span>
                  </>
                ) : (
                  <>
                    <Package size={14} />
                    <span>Create Shipment</span>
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
