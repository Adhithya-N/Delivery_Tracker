-- TrackFlow Concurrency Defense: Partial unique indexes on active shipment assignments.
-- Guarantees at the database engine level that neither a driver nor a vehicle
-- can be assigned to more than one active shipment concurrently.

-- Create partial unique index on active shipment assignments for driver
CREATE UNIQUE INDEX "shipments_active_driver_unique_idx"
ON "shipments"("driverId")
WHERE "driverId" IS NOT NULL AND "status" IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');

-- Create partial unique index on active shipment assignments for vehicle
CREATE UNIQUE INDEX "shipments_active_vehicle_unique_idx"
ON "shipments"("vehicleId")
WHERE "vehicleId" IS NOT NULL AND "status" IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');