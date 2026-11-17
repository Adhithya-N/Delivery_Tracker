/**
 * Business-logic helpers for shipment data.
 * Pure functions — no side effects, no component imports.
 */

/**
 * Returns the CSS badge variant for a shipment status.
 */
export function getStatusVariant(status) {
  switch (status) {
    case 'Delivered':   return 'good';
    case 'In Transit':  return 'accent';
    case 'Delayed':     return 'danger';
    case 'Assigned':    return 'warning';
    case 'Created':     return 'neutral';
    default:            return 'neutral';
  }
}

/**
 * Compute KPI metrics from the current data state for Overview.
 */
export function computeKPIs(shipments) {
  const active = shipments.filter(s => s.status !== 'Delivered').length;
  const inTransit = shipments.filter(s => s.status === 'In Transit').length;
  const delayed = shipments.filter(s => s.status === 'Delayed').length;
  return { active, inTransit, delayed };
}

/**
 * Compute summary KPIs specifically for Shipments page (Total, In Transit, Delayed, Delivered).
 */
export function computeShipmentSummaryKPIs(shipments) {
  const total = shipments.length;
  const inTransit = shipments.filter(s => s.status === 'In Transit').length;
  const delayed = shipments.filter(s => s.status === 'Delayed').length;
  const delivered = shipments.filter(s => s.status === 'Delivered').length;
  return { total, inTransit, delayed, delivered };
}

/**
 * Compute fleet summary from drivers and vehicles.
 */
export function computeFleetSummary(drivers, vehicles) {
  const availableDrivers = drivers.filter(d => d.status === 'available').length;
  const inTransitVehicles = vehicles.filter(v => v.status === 'in_transit').length;
  const availableVehicles = vehicles.filter(v => v.status === 'available').length;
  const maintenanceVehicles = vehicles.filter(v => v.status === 'maintenance').length;
  return { availableDrivers, inTransitVehicles, availableVehicles, maintenanceVehicles, total: vehicles.length };
}

/**
 * Compute KPI metrics for Dispatch management page.
 * - awaitingDispatch: Shipments with status === 'Created'
 * - activeAssignments: Shipments currently Assigned, In Transit, or Delayed
 * - availableDrivers: Drivers with status === 'available'
 * - availableVehicles: Vehicles with status === 'available'
 */
export function computeDispatchKPIs(shipments, drivers, vehicles) {
  const awaitingDispatch = shipments.filter(s => s.status === 'Created').length;
  const activeAssignments = shipments.filter(s => s.status === 'Assigned' || s.status === 'In Transit' || s.status === 'Delayed').length;
  const availableDrivers = drivers.filter(d => d.status === 'available').length;
  const availableVehicles = vehicles.filter(v => v.status === 'available').length;
  return { awaitingDispatch, activeAssignments, availableDrivers, availableVehicles };
}

/**
 * Format raw vehicle status to readable text.
 */
export function formatVehicleStatus(status) {
  switch (status) {
    case 'in_transit':  return 'In Transit';
    case 'available':   return 'Available';
    case 'maintenance': return 'Maintenance';
    case 'off_duty':    return 'Off Duty';
    default:            return status;
  }
}

/**
 * Returns CSS badge variant for vehicle status.
 */
export function getVehicleStatusVariant(status) {
  switch (status) {
    case 'in_transit':  return 'accent';
    case 'available':   return 'good';
    case 'maintenance': return 'warning';
    case 'off_duty':    return 'neutral';
    default:            return 'neutral';
  }
}

/**
 * Compute KPI metrics for vehicle fleet page.
 */
export function computeVehicleKPIs(vehicles) {
  const total = vehicles.length;
  const available = vehicles.filter(v => v.status === 'available').length;
  const inTransit = vehicles.filter(v => v.status === 'in_transit').length;
  const maintenance = vehicles.filter(v => v.status === 'maintenance').length;
  const utilizationRate = total > 0 ? Math.round((inTransit / total) * 100) : 0;
  return { total, available, inTransit, maintenance, utilizationRate };
}

/**
 * Filter and sort vehicles by search, status, type, and sort options.
 */
export function filterVehicles(vehicles, searchTerm, statusFilter = 'all', typeFilter = 'all', sortBy = 'id', sortOrder = 'asc', shipments = [], drivers = []) {
  let result = [...vehicles];

  // Status Filter
  if (statusFilter && statusFilter !== 'all') {
    result = result.filter(v => v.status === statusFilter);
  }

  // Type Filter
  if (typeFilter && typeFilter !== 'all') {
    result = result.filter(v => v.type === typeFilter);
  }

  // Search Filter
  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    result = result.filter(v => {
      const activeShipment = shipments.find(s => s.vehicleId === v.id && s.status !== 'Delivered');
      const driver = activeShipment ? drivers.find(d => d.id === activeShipment.driverId) : null;

      return (
        v.id.toLowerCase().includes(term) ||
        v.regNumber.toLowerCase().includes(term) ||
        v.type.toLowerCase().includes(term) ||
        (v.currentLocation && v.currentLocation.toLowerCase().includes(term)) ||
        (driver && driver.name.toLowerCase().includes(term)) ||
        (activeShipment && activeShipment.id.toLowerCase().includes(term))
      );
    });
  }

  // Sorting
  result.sort((a, b) => {
    let comp = 0;
    if (sortBy === 'id') {
      comp = a.id.localeCompare(b.id);
    } else if (sortBy === 'regNumber') {
      comp = a.regNumber.localeCompare(b.regNumber);
    } else if (sortBy === 'capacity') {
      const capA = parseFloat(a.capacity) || 0;
      const capB = parseFloat(b.capacity) || 0;
      comp = capA - capB;
    } else if (sortBy === 'fuelLevel') {
      comp = a.fuelLevel - b.fuelLevel;
    } else if (sortBy === 'lastUpdated') {
      const timeA = a.lastUpdated ? new Date(a.lastUpdated).getTime() : 0;
      const timeB = b.lastUpdated ? new Date(b.lastUpdated).getTime() : 0;
      comp = timeB - timeA;
    } else if (sortBy === 'lastServiceDate') {
      const timeA = a.lastServiceDate ? new Date(a.lastServiceDate).getTime() : 0;
      const timeB = b.lastServiceDate ? new Date(b.lastServiceDate).getTime() : 0;
      comp = timeB - timeA;
    }
    return sortOrder === 'desc' ? -comp : comp;
  });

  return result;
}

/**
 * Format raw driver status to readable text.
 */
export function formatDriverStatus(status) {
  switch (status) {
    case 'on_trip':   return 'On Trip';
    case 'available': return 'Available';
    case 'off_duty':  return 'Off Duty';
    default:          return status;
  }
}

/**
 * Returns CSS badge variant for driver status.
 */
export function getDriverStatusVariant(status) {
  switch (status) {
    case 'on_trip':   return 'accent';
    case 'available': return 'good';
    case 'off_duty':  return 'neutral';
    default:          return 'neutral';
  }
}

/**
 * Compute KPI metrics for driver management page.
 */
export function computeDriverKPIs(drivers) {
  const total = drivers.length;
  const available = drivers.filter(d => d.status === 'available').length;
  const onTrip = drivers.filter(d => d.status === 'on_trip').length;
  const offDuty = drivers.filter(d => d.status === 'off_duty').length;
  return { total, available, onTrip, offDuty };
}

/**
 * Filter and sort drivers by search term, status, assignment availability, and sort options.
 */
export function filterDrivers(drivers, searchTerm, statusFilter = 'all', assignmentFilter = 'all', sortBy = 'name', sortOrder = 'asc', shipments = []) {
  let result = [...drivers];

  // Status filter
  if (statusFilter && statusFilter !== 'all') {
    result = result.filter(d => d.status === statusFilter);
  }

  // Assignment filter
  if (assignmentFilter && assignmentFilter !== 'all') {
    result = result.filter(d => {
      const activeShipment = shipments.find(s => s.driverId === d.id && s.status !== 'Delivered');
      return assignmentFilter === 'assigned' ? !!activeShipment : !activeShipment;
    });
  }

  // Search filter
  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    result = result.filter(d =>
      d.id.toLowerCase().includes(term) ||
      d.name.toLowerCase().includes(term) ||
      (d.phone && d.phone.toLowerCase().includes(term)) ||
      (d.baseCity && d.baseCity.toLowerCase().includes(term))
    );
  }

  // Sorting
  result.sort((a, b) => {
    let comp = 0;
    if (sortBy === 'name') {
      comp = a.name.localeCompare(b.name);
    } else if (sortBy === 'id') {
      comp = a.id.localeCompare(b.id);
    } else if (sortBy === 'rating') {
      comp = b.rating - a.rating;
    } else if (sortBy === 'completedDeliveries') {
      comp = (b.completedDeliveries || 0) - (a.completedDeliveries || 0);
    }
    return sortOrder === 'desc' ? -comp : comp;
  });

  return result;
}

/**
 * Filter and sort shipments by search term, status, priority, and sort options.
 * Backward compatible with (shipments, search, status, drivers) signature.
 */
export function filterShipments(shipments, searchTerm, statusFilter, priorityFilter = 'all', drivers = [], sortBy = 'id', sortOrder = 'asc') {
  let actualDrivers = drivers;
  let actualPriority = priorityFilter;

  // Backward compatibility overload if 4th parameter is the drivers array
  if (Array.isArray(priorityFilter)) {
    actualDrivers = priorityFilter;
    actualPriority = 'all';
  }

  let result = [...shipments];

  // Status Filter
  if (statusFilter && statusFilter !== 'all') {
    result = result.filter(s => s.status === statusFilter);
  }

  // Priority Filter
  if (actualPriority && actualPriority !== 'all') {
    result = result.filter(s => s.priority === actualPriority);
  }

  // Search Filter
  if (searchTerm) {
    const term = searchTerm.toLowerCase();
    result = result.filter(s => {
      const driver = Array.isArray(actualDrivers) ? actualDrivers.find(d => d.id === s.driverId) : null;
      return (
        s.id.toLowerCase().includes(term) ||
        s.origin.toLowerCase().includes(term) ||
        s.destination.toLowerCase().includes(term) ||
        (driver && driver.name.toLowerCase().includes(term))
      );
    });
  }

  // Sorting
  result.sort((a, b) => {
    let comp = 0;
    if (sortBy === 'id') {
      comp = a.id.localeCompare(b.id);
    } else if (sortBy === 'eta') {
      const timeA = a.eta ? new Date(a.eta).getTime() : 0;
      const timeB = b.eta ? new Date(b.eta).getTime() : 0;
      comp = timeA - timeB;
    } else if (sortBy === 'priority') {
      const order = { High: 3, Medium: 2, Low: 1 };
      comp = (order[b.priority] || 0) - (order[a.priority] || 0);
    } else if (sortBy === 'createdAt') {
      comp = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    return sortOrder === 'desc' ? -comp : comp;
  });

  return result;
}

/**
 * Format an ISO timestamp to a human-readable relative string.
 * e.g., "2 hours ago", "Just now", "in 3h"
 */
export function timeAgo(isoString) {
  if (!isoString) return '—';
  const diff = Date.now() - new Date(isoString).getTime();
  if (diff < 0) {
    // Future date — ETA
    const mins = Math.round(Math.abs(diff) / 60000);
    if (mins < 60) return `in ${mins}m`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `in ${hrs}h`;
    return `in ${Math.round(hrs / 24)}d`;
  }
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

/**
 * Global search across shipments, drivers, and vehicles.
 * Returns grouped results: { shipments: [], drivers: [], vehicles: [] }.
 */
export function globalSearch(term, shipments, drivers, vehicles) {
  if (!term || term.length < 2) return { shipments: [], drivers: [], vehicles: [] };
  const t = term.toLowerCase();

  const matchedShipments = shipments.filter(s =>
    s.id.toLowerCase().includes(t) ||
    s.origin.toLowerCase().includes(t) ||
    s.destination.toLowerCase().includes(t)
  ).slice(0, 5);

  const matchedDrivers = drivers.filter(d =>
    d.id.toLowerCase().includes(t) ||
    d.name.toLowerCase().includes(t)
  ).slice(0, 5);

  const matchedVehicles = vehicles.filter(v =>
    v.id.toLowerCase().includes(t) ||
    v.regNumber.toLowerCase().includes(t) ||
    v.type.toLowerCase().includes(t)
  ).slice(0, 5);

  return { shipments: matchedShipments, drivers: matchedDrivers, vehicles: matchedVehicles };
}

/**
 * Get activity icon type string based on event type.
 */
export function getActivityIcon(type) {
  switch (type) {
    case 'shipment_created':   return 'package-plus';
    case 'status_change':      return 'refresh-cw';
    case 'driver_assigned':    return 'user-check';
    case 'delivery_completed': return 'check-circle';
    case 'vehicle_alert':      return 'alert-triangle';
    default:                   return 'activity';
  }
}

/**
 * Get color variant for an activity type.
 */
export function getActivityVariant(type) {
  switch (type) {
    case 'delivery_completed': return 'good';
    case 'status_change':      return 'warning';
    case 'vehicle_alert':      return 'danger';
    case 'driver_assigned':    return 'accent';
    case 'shipment_created':   return 'neutral';
    default:                   return 'neutral';
  }
}

/**
 * Format activity event type to clean human-readable title.
 */
export function formatActivityType(type) {
  switch (type) {
    case 'shipment_created':   return 'Shipment Created';
    case 'status_change':      return 'Status Change';
    case 'driver_assigned':    return 'Driver Assigned';
    case 'delivery_completed': return 'Delivery Completed';
    case 'vehicle_alert':      return 'Vehicle Alert';
    default:
      if (!type) return 'System Event';
      return type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
}

/**
 * Format timestamp to localized readable string.
 */
export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

/**
 * Derive actor or source for an activity event.
 */
export function getActivityActor(activity) {
  if (!activity) return 'System';
  if (activity.actor) return activity.actor;
  switch (activity.type) {
    case 'driver_assigned':    return 'Dispatcher';
    case 'vehicle_alert':      return 'Telematics Sensor';
    case 'delivery_completed': return 'Driver App';
    case 'status_change':      return 'Operations';
    case 'shipment_created':   return 'Order Ingestion';
    default:                   return 'System Automation';
  }
}

/**
 * Compute KPI metrics for the Activity page.
 */
export function computeActivityKPIs(activities = []) {
  const total = activities.length;
  const shipmentEvents = activities.filter(a =>
    ['shipment_created', 'status_change', 'delivery_completed'].includes(a.type) ||
    (a.shipmentId && a.type !== 'driver_assigned')
  ).length;
  const dispatchEvents = activities.filter(a => a.type === 'driver_assigned').length;
  const fleetEvents = activities.filter(a =>
    a.type === 'vehicle_alert' ||
    (a.vehicleId && a.type !== 'driver_assigned') ||
    (a.driverId && a.type !== 'driver_assigned')
  ).length;

  return { total, shipmentEvents, dispatchEvents, fleetEvents };
}

/**
 * Filter and sort activities by search term, category, shipment ID, and sort order.
 */
export function filterActivities(activities = [], searchTerm = '', categoryFilter = 'all', shipmentIdFilter = 'all', sortBy = 'newest') {
  let result = [...activities];

  // Category filter
  if (categoryFilter && categoryFilter !== 'all') {
    result = result.filter(a => a.type === categoryFilter);
  }

  // Shipment ID filter
  if (shipmentIdFilter && shipmentIdFilter !== 'all') {
    result = result.filter(a => a.shipmentId === shipmentIdFilter);
  }

  // Search filter
  if (searchTerm && searchTerm.trim()) {
    const term = searchTerm.trim().toLowerCase();
    result = result.filter(a => {
      const actor = getActivityActor(a).toLowerCase();
      const typeLabel = formatActivityType(a.type).toLowerCase();
      return (
        (a.id && a.id.toLowerCase().includes(term)) ||
        (a.message && a.message.toLowerCase().includes(term)) ||
        (a.shipmentId && a.shipmentId.toLowerCase().includes(term)) ||
        (a.driverId && a.driverId.toLowerCase().includes(term)) ||
        (a.vehicleId && a.vehicleId.toLowerCase().includes(term)) ||
        typeLabel.includes(term) ||
        actor.includes(term)
      );
    });
  }

  // Sorting
  result.sort((a, b) => {
    const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return sortBy === 'oldest' ? timeA - timeB : timeB - timeA;
  });

  return result;
}

/**
 * Extract 2-letter uppercase initials from user display name.
 */
export function getInitials(name) {
  if (!name || typeof name !== 'string') return 'AD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
