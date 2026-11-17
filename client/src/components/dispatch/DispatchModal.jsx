import { useState, useEffect } from 'react';
import { X, Send, Truck, User, Package, AlertCircle, CheckCircle, ShieldCheck, RefreshCw } from 'lucide-react';
import PriorityBadge from '../ui/PriorityBadge';
import { assignDispatch } from '../../services/dispatchApi';

/**
 * Transactional Dispatch Assignment Modal.
 * Executes POST /api/dispatch/assign to pair an eligible shipment with an available driver and vehicle.
 */
export default function DispatchModal({
  open,
  initialShipmentId = '',
  onClose,
  onSuccess,
  onError,
  eligibleShipments = [],
  availableDrivers = [],
  availableVehicles = [],
}) {
  // Selected PostgreSQL CUIDs
  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  // Submitting & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Track initial shipment intent so async data load can resolve CUID without overwriting user changes
  const [syncedInitialId, setSyncedInitialId] = useState(null);

  // Initialize modal state on open
  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setSuccessMsg('');
      setIsSubmitting(false);

      if (initialShipmentId) {
        const matched = eligibleShipments.find(
          s => s.backendId === initialShipmentId || s.id === initialShipmentId || s.trackingNumber === initialShipmentId
        );
        const resolvedId = matched ? (matched.backendId || matched.id) : initialShipmentId;
        setSelectedShipmentId(resolvedId);
        setSyncedInitialId(initialShipmentId);
      } else {
        setSelectedShipmentId('');
        setSyncedInitialId(null);
      }
      setSelectedDriverId('');
      setSelectedVehicleId('');
    }
  }, [open, initialShipmentId]);

  // Synchronize initial selection if eligibleShipments loads asynchronously after modal is opened
  useEffect(() => {
    if (open && syncedInitialId && eligibleShipments.length > 0) {
      const matched = eligibleShipments.find(
        s => s.backendId === syncedInitialId || s.id === syncedInitialId || s.trackingNumber === syncedInitialId
      );
      if (matched) {
        const canonicalId = matched.backendId || matched.id;
        // Only update if current selection matches the raw initial identifier
        setSelectedShipmentId(prev => (prev === syncedInitialId || !prev ? canonicalId : prev));
      }
    }
  }, [open, syncedInitialId, eligibleShipments]);

  // Handle Escape key close
  useEffect(() => {
    if (!open) return;
    function handleKey(e) {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  // Selected entity details for review preview
  const selectedShipment = eligibleShipments.find(
    s => s.backendId === selectedShipmentId || s.id === selectedShipmentId || s.trackingNumber === selectedShipmentId
  );
  const selectedDriver = availableDrivers.find(
    d => d.backendId === selectedDriverId || d.id === selectedDriverId
  );
  const selectedVehicle = availableVehicles.find(
    v => v.backendId === selectedVehicleId || v.id === selectedVehicleId
  );

  async function handleConfirm(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedShipmentId) {
      setErrorMsg('Please select an eligible shipment awaiting dispatch.');
      return;
    }
    if (!selectedDriverId) {
      setErrorMsg('Please select an available driver.');
      return;
    }
    if (!selectedVehicleId) {
      setErrorMsg('Please select an available vehicle.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      // Always submit canonical backend identifiers
      const canonicalShipmentId = selectedShipment?.backendId || selectedShipmentId;
      const canonicalDriverId = selectedDriver?.backendId || selectedDriverId;
      const canonicalVehicleId = selectedVehicle?.backendId || selectedVehicleId;

      // Send authoritative backend transaction (actor is automatically derived from auth session)
      const res = await assignDispatch({
        shipmentId: canonicalShipmentId,
        driverId: canonicalDriverId,
        vehicleId: canonicalVehicleId,
      });

      const message =
        res?.message ||
        `Shipment ${selectedShipment?.trackingNumber || selectedShipment?.id} successfully dispatched to ${selectedDriver?.name} with ${selectedVehicle?.regNumber || selectedVehicle?.registrationNumber}!`;

      setSuccessMsg(message);

      if (typeof onSuccess === 'function') {
        onSuccess(res?.data, message);
      }

      // Close modal after brief confirmation feedback
      setTimeout(() => {
        onClose();
        setSuccessMsg('');
      }, 1400);
    } catch (err) {
      // Backend conflict (409) or validation failure (400)
      setErrorMsg(err.message || 'Dispatch transaction failed. Please verify resource eligibility and retry.');
      if (typeof onError === 'function') {
        onError(err);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="drawer-overlay flex items-center justify-center p-4 z-50" role="dialog" aria-modal="true">
      <div
        className="bg-white rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-navy-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-navy-200 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
              <Send size={18} className="text-accent" />
            </div>
            <div>
              <h2 className="text-base font-bold text-navy-900">Transactional Dispatch Assignment</h2>
              <p className="text-xs text-navy-500">Atomic database pairing of shipment, driver, and vehicle</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-navy-400 hover:text-navy-900 rounded-lg hover:bg-navy-100 transition disabled:opacity-50"
            aria-label="Close dispatch modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5">
          {/* PostgreSQL Transaction Info Banner */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-center gap-2 text-xs text-emerald-800">
            <ShieldCheck size={16} className="text-emerald-600 flex-shrink-0" />
            <span>Authoritative PostgreSQL Transaction &middot; Enforces Row Locks &amp; Uniqueness</span>
          </div>

          {/* Success Banner */}
          {successMsg && (
            <div className="bg-status-good-bg border border-status-good/40 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-status-good font-medium">
              <CheckCircle size={18} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm">Dispatch Transaction Committed!</p>
                <p>{successMsg}</p>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="bg-status-danger-bg border border-status-danger/40 rounded-lg p-3 flex items-start gap-2 text-xs text-status-danger font-medium">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Dispatch Assignment Rejected</p>
                <p className="text-[11px] mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Step 1: Select Shipment */}
          <div className="space-y-1.5">
            <label htmlFor="select-shipment" className="text-xs font-semibold text-navy-700 flex items-center gap-1.5">
              <Package size={14} className="text-navy-400" />
              1. Select Eligible Shipment (Status: CREATED)
            </label>
            <select
              id="select-shipment"
              value={selectedShipmentId}
              disabled={isSubmitting}
              onChange={e => {
                setSelectedShipmentId(e.target.value);
                setErrorMsg('');
              }}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-900 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">-- Choose Shipment --</option>
              {eligibleShipments.map(s => {
                const cuid = s.backendId || s.id;
                return (
                  <option key={cuid} value={cuid}>
                    {s.trackingNumber || s.id} &middot; {s.origin} → {s.destination} ({s.priority} Priority)
                  </option>
                );
              })}
            </select>
            {eligibleShipments.length === 0 && (
              <p className="text-[11px] text-amber-600 font-medium">
                No shipments in CREATED status currently awaiting dispatch.
              </p>
            )}
          </div>

          {/* Step 2: Select Driver */}
          <div className="space-y-1.5">
            <label htmlFor="select-driver" className="text-xs font-semibold text-navy-700 flex items-center gap-1.5">
              <User size={14} className="text-navy-400" />
              2. Select Available Driver (Status: AVAILABLE)
            </label>
            <select
              id="select-driver"
              value={selectedDriverId}
              disabled={isSubmitting}
              onChange={e => {
                setSelectedDriverId(e.target.value);
                setErrorMsg('');
              }}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-900 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">-- Choose Driver --</option>
              {availableDrivers.map(d => {
                const cuid = d.backendId || d.id;
                return (
                  <option key={cuid} value={cuid}>
                    {d.name} &middot; Rating: {d.rating} ⭐ &middot; Base: {d.baseCity || 'Hub'}
                  </option>
                );
              })}
            </select>
            {availableDrivers.length === 0 && (
              <p className="text-[11px] text-status-danger font-medium">
                No drivers currently available for route assignment.
              </p>
            )}
          </div>

          {/* Step 3: Select Vehicle */}
          <div className="space-y-1.5">
            <label htmlFor="select-vehicle" className="text-xs font-semibold text-navy-700 flex items-center gap-1.5">
              <Truck size={14} className="text-navy-400" />
              3. Select Available Vehicle (Status: AVAILABLE)
            </label>
            <select
              id="select-vehicle"
              value={selectedVehicleId}
              disabled={isSubmitting}
              onChange={e => {
                setSelectedVehicleId(e.target.value);
                setErrorMsg('');
              }}
              className="w-full text-xs border border-navy-200 rounded-lg p-2.5 bg-white text-navy-900 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">-- Choose Vehicle --</option>
              {availableVehicles.map(v => {
                const cuid = v.backendId || v.id;
                return (
                  <option key={cuid} value={cuid}>
                    {v.regNumber || v.registrationNumber} ({v.type}) &middot; Fuel: {v.fuelLevel}%
                  </option>
                );
              })}
            </select>
            {availableVehicles.length === 0 && (
              <p className="text-[11px] text-status-danger font-medium">
                No fleet vehicles currently available for assignment.
              </p>
            )}
          </div>

          {/* Assignment Review Box */}
          {selectedShipment && (
            <div className="p-3.5 bg-navy-50/80 border border-navy-200 rounded-xl space-y-2 text-xs">
              <h4 className="font-semibold text-navy-800 uppercase tracking-wider text-[11px] flex items-center gap-1">
                Assignment Review Summary
              </h4>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-navy-500">Route:</span>
                  <span className="font-semibold text-navy-900">
                    {selectedShipment.origin} &rarr; {selectedShipment.destination}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-navy-500">Priority:</span>
                  <PriorityBadge priority={selectedShipment.priority} />
                </div>
                {selectedDriver && (
                  <div className="flex justify-between">
                    <span className="text-navy-500">Assigned Driver:</span>
                    <span className="font-semibold text-navy-900">
                      {selectedDriver.name} ({selectedDriver.phone || 'Ready'})
                    </span>
                  </div>
                )}
                {selectedVehicle && (
                  <div className="flex justify-between">
                    <span className="text-navy-500">Assigned Vehicle:</span>
                    <span className="font-semibold text-navy-900 font-mono">
                      {selectedVehicle.regNumber || selectedVehicle.registrationNumber} ({selectedVehicle.type})
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2 border-t border-navy-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-navy-700 bg-navy-100 rounded-lg hover:bg-navy-200 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                !selectedShipmentId ||
                !selectedDriverId ||
                !selectedVehicleId ||
                eligibleShipments.length === 0
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-dark transition disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Committing Transaction...</span>
                </>
              ) : (
                <>
                  <Send size={13} />
                  <span>Commit Dispatch Assignment</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
