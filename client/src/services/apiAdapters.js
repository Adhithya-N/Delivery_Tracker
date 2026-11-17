/**
 * API Adapters Layer for TrackFlow.
 * Translates backend relational models and uppercase enums into UI-ready shapes
 * while preserving backend IDs and relational references.
 */

/**
 * Format backend status enum into UI Title Case string.
 * @param {string} status - e.g. 'IN_TRANSIT', 'DELIVERED'
 * @returns {string} - e.g. 'In Transit', 'Delivered'
 */
export function formatBackendShipmentStatus(status) {
  if (!status) return 'Created';
  switch (status.toUpperCase()) {
    case 'IN_TRANSIT': return 'In Transit';
    case 'DELIVERED':  return 'Delivered';
    case 'DELAYED':    return 'Delayed';
    case 'ASSIGNED':   return 'Assigned';
    case 'CREATED':    return 'Created';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  }
}

/**
 * Format backend priority enum to UI capitalized string.
 * @param {string} priority - e.g. 'HIGH', 'MEDIUM', 'LOW'
 * @returns {string} - e.g. 'High', 'Medium', 'Low'
 */
export function formatBackendPriority(priority) {
  if (!priority) return 'Medium';
  switch (priority.toUpperCase()) {
    case 'HIGH':   return 'High';
    case 'MEDIUM': return 'Medium';
    case 'LOW':    return 'Low';
    default:
      return priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
  }
}

/**
 * Adapt a backend Shipment object to UI shape.
 */
export function adaptShipment(backendShipment) {
  if (!backendShipment) return null;

  return {
    // UI expects tracking identifier in id or trackingNumber
    id: backendShipment.trackingNumber || backendShipment.id,
    backendId: backendShipment.id,
    trackingNumber: backendShipment.trackingNumber || backendShipment.id,
    origin: backendShipment.origin,
    destination: backendShipment.destination,
    status: formatBackendShipmentStatus(backendShipment.status),
    rawStatus: backendShipment.status,
    priority: formatBackendPriority(backendShipment.priority),
    rawPriority: backendShipment.priority,
    weight: backendShipment.weight || null,
    eta: backendShipment.estimatedDelivery || null,
    estimatedDelivery: backendShipment.estimatedDelivery || null,
    actualDelivery: backendShipment.actualDelivery || null,
    driverId: backendShipment.driverId || null,
    vehicleId: backendShipment.vehicleId || null,
    createdAt: backendShipment.createdAt,
    updatedAt: backendShipment.updatedAt,
    driver: backendShipment.driver ? adaptDriver(backendShipment.driver) : null,
    vehicle: backendShipment.vehicle ? adaptVehicle(backendShipment.vehicle) : null,
    activities: Array.isArray(backendShipment.activities)
      ? backendShipment.activities.map(adaptActivity)
      : [],
  };
}

/**
 * Adapt a backend Driver object to UI shape.
 */
export function adaptDriver(backendDriver) {
  if (!backendDriver) return null;

  return {
    id: backendDriver.id,
    backendId: backendDriver.id,
    name: backendDriver.name,
    phone: backendDriver.phone || '',
    licenseNo: backendDriver.licenseNumber || '',
    licenseNumber: backendDriver.licenseNumber || '',
    status: backendDriver.status ? backendDriver.status.toLowerCase() : 'available',
    rawStatus: backendDriver.status,
    rating: typeof backendDriver.rating === 'number' ? backendDriver.rating : 4.8,
    completedDeliveries: backendDriver.completedDeliveries || 0,
    experience: backendDriver.experience || '',
    baseCity: backendDriver.baseCity || '',
    shipments: Array.isArray(backendDriver.shipments)
      ? backendDriver.shipments.map(adaptShipment)
      : [],
    activities: Array.isArray(backendDriver.activities)
      ? backendDriver.activities.map(adaptActivity)
      : [],
    createdAt: backendDriver.createdAt,
    updatedAt: backendDriver.updatedAt,
  };
}

/**
 * Adapt a backend Vehicle object to UI shape.
 */
export function adaptVehicle(backendVehicle) {
  if (!backendVehicle) return null;

  return {
    id: backendVehicle.id,
    backendId: backendVehicle.id,
    regNumber: backendVehicle.registrationNumber || '',
    registrationNumber: backendVehicle.registrationNumber || '',
    type: backendVehicle.type,
    capacity: backendVehicle.capacity || '',
    status: backendVehicle.status ? backendVehicle.status.toLowerCase() : 'available',
    rawStatus: backendVehicle.status,
    fuelLevel: typeof backendVehicle.fuelLevel === 'number' ? backendVehicle.fuelLevel : 75,
    currentLocation: backendVehicle.currentLocation || '',
    lastServiceDate: backendVehicle.lastServiceDate || null,
    lastUpdated: backendVehicle.updatedAt,
    updatedAt: backendVehicle.updatedAt,
    notes: backendVehicle.notes || '',
    shipments: Array.isArray(backendVehicle.shipments)
      ? backendVehicle.shipments.map(adaptShipment)
      : [],
    activities: Array.isArray(backendVehicle.activities)
      ? backendVehicle.activities.map(adaptActivity)
      : [],
  };
}

/**
 * Adapt a backend Activity record to UI shape.
 */
export function adaptActivity(backendActivity) {
  if (!backendActivity) return null;

  // Normalized lowercase category (e.g., 'driver_assigned')
  const uiType = backendActivity.type ? backendActivity.type.toLowerCase() : 'system_notice';

  return {
    id: backendActivity.id,
    type: uiType,
    rawType: backendActivity.type,
    message: backendActivity.description || '',
    description: backendActivity.description || '',
    timestamp: backendActivity.createdAt,
    createdAt: backendActivity.createdAt,
    actor: backendActivity.actor || 'System',
    metadata: backendActivity.metadata || null,
    shipmentId: backendActivity.shipment?.trackingNumber || backendActivity.shipmentId || null,
    driverId: backendActivity.driver?.name || backendActivity.driverId || null,
    vehicleId: backendActivity.vehicle?.registrationNumber || backendActivity.vehicleId || null,
    shipment: backendActivity.shipment ? adaptShipment(backendActivity.shipment) : null,
    driver: backendActivity.driver ? adaptDriver(backendActivity.driver) : null,
    vehicle: backendActivity.vehicle ? adaptVehicle(backendActivity.vehicle) : null,
  };
}

/**
 * Adapt backend GET /dashboard/summary response to UI dashboard shape.
 */
export function adaptDashboardSummary(backendSummary) {
  if (!backendSummary) return null;

  const shipments = backendSummary.shipments || {};
  const fleet = backendSummary.fleet || {};
  const drivers = fleet.drivers || {};
  const vehicles = fleet.vehicles || {};
  const dispatch = backendSummary.dispatch || {};
  const activity = backendSummary.activity || {};

  // Active shipments = non-delivered shipments
  const activeShipments = (shipments.total || 0) - (shipments.delivered || 0);

  return {
    kpis: {
      active: activeShipments >= 0 ? activeShipments : 0,
      inTransit: shipments.byStatus?.IN_TRANSIT || 0,
      delayed: shipments.delayed || 0,
      delivered: shipments.delivered || 0,
      total: shipments.total || 0,
    },
    fleet: {
      availableDrivers: drivers.available || 0,
      totalDrivers: drivers.total || 0,
      onTripDrivers: drivers.onTrip || 0,
      offDutyDrivers: drivers.offDuty || 0,
      inTransitVehicles: vehicles.inTransit || 0,
      availableVehicles: vehicles.available || 0,
      maintenanceVehicles: vehicles.maintenance || 0,
      offDutyVehicles: vehicles.offDuty || 0,
      totalVehicles: vehicles.total || 0,
      total: vehicles.total || 0, // Alias for progress bar total calculation
    },
    dispatch: {
      inTransitOrAssigned: dispatch.inTransitOrAssigned || 0,
      awaitingDispatch: dispatch.awaitingDispatch || 0,
      activeAssignments: dispatch.activeAssignments || 0,
    },
    activity: {
      total: activity.total || 0,
      recentEvents: Array.isArray(activity.recentEvents)
        ? activity.recentEvents.map(adaptActivity)
        : [],
    },
  };
}

/**
 * Translate client category filter into backend ActivityType enum string.
 * @param {string} uiCategory - e.g. 'shipment_created', 'all'
 * @returns {string|undefined} - e.g. 'SHIPMENT_CREATED' or undefined
 */
export function toBackendActivityType(uiCategory) {
  if (!uiCategory || uiCategory === 'all') return undefined;
  return uiCategory.toUpperCase();
}

/**
 * Translate client status string to backend ShipmentStatus enum.
 * @param {string} uiStatus - e.g. 'In Transit', 'all'
 * @returns {string|undefined} - e.g. 'IN_TRANSIT' or undefined
 */
export function toBackendShipmentStatus(uiStatus) {
  if (!uiStatus || uiStatus === 'all') return undefined;
  return uiStatus.trim().toUpperCase().replace(/\s+/g, '_');
}

/**
 * Translate client priority string to backend Priority enum.
 * @param {string} uiPriority - e.g. 'High', 'all'
 * @returns {string|undefined} - e.g. 'HIGH' or undefined
 */
export function toBackendPriority(uiPriority) {
  if (!uiPriority || uiPriority === 'all') return undefined;
  return uiPriority.trim().toUpperCase();
}

/**
 * Translate client driver status to backend DriverStatus enum.
 * @param {string} uiStatus - e.g. 'available', 'on_trip', 'off_duty'
 * @returns {string|undefined} - e.g. 'AVAILABLE', 'ON_TRIP', 'OFF_DUTY'
 */
export function toBackendDriverStatus(uiStatus) {
  if (!uiStatus || uiStatus === 'all') return undefined;
  return uiStatus.trim().toUpperCase().replace(/\s+/g, '_');
}

/**
 * Format backend DriverStatus enum to display label.
 */
export function formatBackendDriverStatus(backendStatus) {
  if (!backendStatus) return 'Available';
  switch (backendStatus.toUpperCase()) {
    case 'AVAILABLE': return 'Available';
    case 'ON_TRIP':   return 'On Delivery / Trip';
    case 'OFF_DUTY':  return 'Off Duty';
    default: return backendStatus;
  }
}

/**
 * Translate client vehicle status to backend VehicleStatus enum.
 * @param {string} uiStatus - e.g. 'available', 'in_transit', 'maintenance', 'off_duty'
 * @returns {string|undefined} - e.g. 'AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OFF_DUTY'
 */
export function toBackendVehicleStatus(uiStatus) {
  if (!uiStatus || uiStatus === 'all') return undefined;
  return uiStatus.trim().toUpperCase().replace(/\s+/g, '_');
}

/**
 * Format backend VehicleStatus enum to display label.
 */
export function formatBackendVehicleStatus(backendStatus) {
  if (!backendStatus) return 'Available';
  switch (backendStatus.toUpperCase()) {
    case 'AVAILABLE':   return 'Available';
    case 'IN_TRANSIT':  return 'In Transit';
    case 'MAINTENANCE': return 'Maintenance';
    case 'OFF_DUTY':    return 'Off Duty';
    default: return backendStatus;
  }
}


