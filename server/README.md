# TrackFlow Backend API

TrackFlow is a high-performance logistics & shipment orchestration platform backend built with Node.js, Express (ES modules), PostgreSQL, and Prisma ORM.

---

## Getting Started

### Prerequisites
- **Node.js**: v18+ (tested on Node v24 LTS)
- **PostgreSQL**: 15+ running locally or remotely

### Environment Setup
Create a `.env` file in the `server` directory based on `.env.example`:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/trackflow_db?schema=public"
```

### Installation & Database Initialization
```bash
# Install dependencies
npm install

# Run database migrations
npm run prisma:migrate

# Generate Prisma Client
npm run prisma:generate

# Start development server with hot reload
npm run dev
```

The API will be available at `http://localhost:5000`.

---

## Architectural Principles

1. **Layered Separation of Concerns**:
   - `src/routes/`: Route declarations and endpoint bindings.
   - `src/controllers/`: HTTP request validation, status codes, and JSON response serialization.
   - `src/services/`: Pure business logic, transaction boundaries, and Prisma database queries.
   - `src/config/`: Centralized environment configurations and Prisma Client singleton.
   - `src/middleware/`: CORS, 404 handler, and centralized error handling.
   - `src/utils/`: Input validation helpers, enum definitions, and error classes.

2. **Transactional Event Audit History**:
   - Every shipment creation or business entity status update (`Shipment`, `Driver`, `Vehicle`) executes inside an atomic `prisma.$transaction(...)`.
   - If any business update or activity record fails, the entire transaction rolls back cleanly.

3. **Safe Error Handling**:
   - Centralized handler catches `AppError` subclasses, Prisma constraint violations (e.g., `P2002` duplicate conflicts, `P2025` missing records), and malformed JSON bodies without leaking database credentials or stack traces in production.

---

## API Endpoints

### 1. System & Health

#### `GET /api/health`
Checks server uptime and operational status.

**Response (200 OK):**
```json
{
  "success": true,
  "message": "TrackFlow API is running smoothly",
  "app": "TrackFlow",
  "environment": "development",
  "timestamp": "2026-10-11T05:27:37.843Z"
}
```

---

### 2. Shipments API

#### `GET /api/shipments`
List shipments with pagination, enum filtering, and text search.

**Query Parameters:**
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `page` | Integer | `1` | Page number (must be >= 1) |
| `limit` | Integer | `10` | Records per page (1 – 100) |
| `status` | Enum | - | Filter by `ShipmentStatus`: `CREATED`, `ASSIGNED`, `IN_TRANSIT`, `DELAYED`, `DELIVERED` |
| `priority` | Enum | - | Filter by `Priority`: `LOW`, `MEDIUM`, `HIGH` |
| `search` | String | - | Case-insensitive search on `trackingNumber`, `origin`, or `destination` |

**Example Request:**
```
GET /api/shipments?page=1&limit=5&status=IN_TRANSIT&priority=HIGH&search=Chennai
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmv3dt75m0001mf1ci4h0ct5m",
      "trackingNumber": "TRK-1001",
      "origin": "Coimbatore",
      "destination": "Chennai",
      "status": "IN_TRANSIT",
      "priority": "HIGH",
      "weight": "4.2 Ton",
      "estimatedDelivery": "2026-10-12T14:00:00.000Z",
      "actualDelivery": null,
      "createdAt": "2026-10-11T05:27:38.362Z",
      "updatedAt": "2026-10-11T05:27:38.400Z",
      "driverId": "cmv3dt7840008mf1cd8wuwccq",
      "vehicleId": "cmv3dt79y000cmf1cgn8c3bq6",
      "driver": {
        "id": "cmv3dt7840008mf1cd8wuwccq",
        "name": "Rajesh Kumar",
        "phone": "+91 98765 43210",
        "status": "ON_TRIP"
      },
      "vehicle": {
        "id": "cmv3dt79y000cmf1cgn8c3bq6",
        "registrationNumber": "TN 04 AB 1234",
        "type": "Semi-Truck",
        "status": "IN_TRANSIT"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 1,
    "totalPages": 1
  }
}
```

---

#### `GET /api/shipments/:id`
Fetch a single shipment by its database ID, including associated driver, vehicle, and activity event log.

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "cmv3dt75m0001mf1ci4h0ct5m",
    "trackingNumber": "TRK-1001",
    "origin": "Coimbatore",
    "destination": "Chennai",
    "status": "IN_TRANSIT",
    "priority": "HIGH",
    "weight": "4.2 Ton",
    "estimatedDelivery": null,
    "actualDelivery": null,
    "createdAt": "2026-10-11T05:27:38.362Z",
    "updatedAt": "2026-10-11T05:27:38.400Z",
    "driver": { ... },
    "vehicle": { ... },
    "activities": [
      {
        "id": "cmv3dt76z0004mf1cx887m31q",
        "type": "STATUS_CHANGE",
        "description": "Shipment TRK-1001 status changed from CREATED to IN_TRANSIT",
        "actor": "Dispatcher Ramesh",
        "createdAt": "2026-10-11T05:27:38.402Z"
      }
    ]
  }
}
```

---

#### `POST /api/shipments`
Create a new shipment. Automatically initializes status to `CREATED` and records a transactional `SHIPMENT_CREATED` activity.

**Request Body:**
```json
{
  "origin": "Coimbatore",
  "destination": "Chennai",
  "priority": "HIGH",
  "weight": "4.2 Ton",
  "trackingNumber": "TRK-1001",
  "actor": "Dispatcher Ramesh"
}
```

*Notes:*
- `origin` & `destination`: Required strings.
- `trackingNumber`: Optional unique string. If omitted, TrackFlow generates a standard `TRK-XXXX` identifier.
- `priority`: Optional enum (`LOW`, `MEDIUM`, `HIGH`). Default: `MEDIUM`.
- `actor`: Optional string recording the creator for audit trails. Default: `Dispatcher`.

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "cmv3dt75m0001mf1ci4h0ct5m",
    "trackingNumber": "TRK-1001",
    "origin": "Coimbatore",
    "destination": "Chennai",
    "status": "CREATED",
    "priority": "HIGH",
    "weight": "4.2 Ton",
    "createdAt": "2026-10-11T05:27:38.362Z"
  },
  "message": "Shipment created successfully."
}
```

---

#### `PATCH /api/shipments/:id/status`
Update a shipment's lifecycle status.

**Status Transition Rules:**
```
CREATED    --> ASSIGNED, IN_TRANSIT, DELAYED
ASSIGNED   --> CREATED, IN_TRANSIT, DELAYED
IN_TRANSIT --> DELAYED, DELIVERED
DELAYED    --> IN_TRANSIT, DELIVERED
DELIVERED  --> (Terminal State: No further transitions permitted)
```

**Timestamp Behavior:**
- When transitioning to `DELIVERED`, `actualDelivery` is automatically timestamped with the current UTC date.
- Transitions attempting to leave `DELIVERED` are rejected with `400 Bad Request`.

**Request Body:**
```json
{
  "status": "DELIVERED",
  "actor": "Driver Rajesh",
  "notes": "Delivered at Chennai Hub Bay 4"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "cmv3dt75m0001mf1ci4h0ct5m",
    "trackingNumber": "TRK-1001",
    "status": "DELIVERED",
    "actualDelivery": "2026-10-11T05:27:38.423Z",
    "updatedAt": "2026-10-11T05:27:38.423Z"
  },
  "message": "Shipment status updated to 'DELIVERED'."
}
```

---

### 3. Drivers API

#### `GET /api/drivers`
List drivers with pagination, status filter (`AVAILABLE`, `ON_TRIP`, `OFF_DUTY`), and name search.

**Query Parameters:**
`page`, `limit`, `status`, `search`.

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmv3dt7840008mf1cd8wuwccq",
      "name": "Rajesh Kumar",
      "phone": "+91 98765 43210",
      "licenseNumber": "TN-0420150012345",
      "status": "AVAILABLE",
      "rating": 4.8,
      "completedDeliveries": 34,
      "experience": "6 Years",
      "baseCity": "Coimbatore"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

---

#### `GET /api/drivers/:id`
Fetch a driver by database ID with recent shipments and activities.

---

#### `POST /api/drivers`
Create a new driver. Enforces unique phone numbers and license numbers.

**Request Body:**
```json
{
  "name": "Rajesh Kumar",
  "phone": "+91 98765 43210",
  "licenseNumber": "TN-0420150012345",
  "status": "AVAILABLE",
  "rating": 4.8,
  "completedDeliveries": 34,
  "experience": "6 Years",
  "baseCity": "Coimbatore"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": { ... },
  "message": "Driver created successfully."
}
```

**Duplicate Phone/License Response (409 Conflict):**
```json
{
  "success": false,
  "message": "A record with this phone already exists."
}
```

---

#### `PATCH /api/drivers/:id/status`
Update driver status (`AVAILABLE`, `ON_TRIP`, `OFF_DUTY`). Transactionally logs an activity record.

**Request Body:**
```json
{
  "status": "ON_TRIP",
  "actor": "Fleet Manager",
  "description": "Assigned to shipment TRK-1001"
}
```

---

### 4. Vehicles API

#### `GET /api/vehicles`
List vehicles with pagination, status filter (`AVAILABLE`, `IN_TRANSIT`, `MAINTENANCE`, `OFF_DUTY`), and registration/type search.

**Query Parameters:**
`page`, `limit`, `status`, `search`.

---

#### `GET /api/vehicles/:id`
Fetch a vehicle by database ID.

---

#### `POST /api/vehicles`
Register a new fleet vehicle. Enforces unique registration numbers.

**Request Body:**
```json
{
  "registrationNumber": "TN 04 AB 1234",
  "type": "Semi-Truck",
  "capacity": "10 Ton",
  "status": "AVAILABLE",
  "fuelLevel": 85,
  "currentLocation": "Coimbatore Hwy",
  "notes": "Regular maintenance up to date"
}
```

*Notes:*
- `capacity` is preserved as a descriptive string (e.g. `"10 Ton"`).
- `fuelLevel` is validated as an integer percentage between `0` and `100`.

**Response (201 Created):**
```json
{
  "success": true,
  "data": { ... },
  "message": "Vehicle created successfully."
}
```

---

#### `PATCH /api/vehicles/:id/status`
Update vehicle status. When set to `MAINTENANCE`, transactionally creates a `VEHICLE_ALERT` activity record.

**Request Body:**
```json
{
  "status": "MAINTENANCE",
  "actor": "Maintenance Depot",
  "description": "Brake fluid service scheduled"
}
```

---

### 5. Dispatch Assignment Engine

#### `POST /api/dispatch/assign`
Assigns an eligible driver and vehicle to a shipment inside an atomic database transaction with row-level concurrency protection.

**Eligibility Rules:**
1. **Shipment**: Must exist, must have `status: 'CREATED'`, and must not have any pre-assigned driver or vehicle.
2. **Driver**: Must exist, must have `status: 'AVAILABLE'`, and must not be currently allocated to any active shipment (`ASSIGNED`, `IN_TRANSIT`, `DELAYED`).
3. **Vehicle**: Must exist, must have `status: 'AVAILABLE'`, and must not be currently allocated to any active shipment (`ASSIGNED`, `IN_TRANSIT`, `DELAYED`).

**Status Changes Upon Successful Assignment:**
- `Shipment`: Status changes from `CREATED` to `ASSIGNED` with foreign keys `driverId` and `vehicleId` linked.
- `Driver`: Status changes from `AVAILABLE` to `ON_TRIP`.
- `Vehicle`: Status changes from `AVAILABLE` to `IN_TRANSIT`.
- `Activity`: An atomic `DRIVER_ASSIGNED` event is recorded linking shipment, driver, and vehicle.

**Concurrency & Transaction Defense Strategy:**
To protect against race conditions when concurrent requests attempt to claim the same driver or vehicle simultaneously:
1. **Strict Consistent Row-Locking Order**:
   Inside an interactive `prisma.$transaction`, exclusive `SELECT ... FOR UPDATE` locks are acquired in the exact order: `shipments` $\rightarrow$ `drivers` $\rightarrow$ `vehicles`. This serializes concurrent access and eliminates deadlocks.
2. **In-Transaction Fresh State Validation**:
   Once locked, the transaction evaluates fresh, uncommitted row states to guarantee the resources have not been claimed by a preceding committed transaction.
3. **Conditional Atomic State Updates**:
   `updateMany` statements with `WHERE status = 'AVAILABLE'` verify that exactly one row was claimed (`count === 1`).
4. **PostgreSQL Partial Unique Indexes (Engine-Level Guard)**:
   Database-level partial unique indexes physically enforce the active assignment invariant:
   ```sql
   CREATE UNIQUE INDEX "shipments_active_driver_unique_idx"
   ON "shipments"("driverId")
   WHERE "driverId" IS NOT NULL AND "status" IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');

   CREATE UNIQUE INDEX "shipments_active_vehicle_unique_idx"
   ON "shipments"("vehicleId")
   WHERE "vehicleId" IS NOT NULL AND "status" IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');
   ```
5. **Bounded Exponential Backoff Retries**:
   Transient serialization conflicts (`40001` or `P2034`) or deadlocks (`40P01`) are automatically retried up to 3 times with exponential backoff before returning a descriptive `409 Conflict`.

**Request Body:**
```json
{
  "shipmentId": "cmv3e50x90001mfpoi84yzltc",
  "driverId": "cmv3e50xz0004mfpoodvif5xt",
  "vehicleId": "cmv3e50ym0005mfpodl812ve7",
  "actor": "Dispatcher Ananya"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "cmv3e50x90001mfpoi84yzltc",
    "trackingNumber": "TRK-2953",
    "origin": "Bengaluru Hub",
    "destination": "Hyderabad Central",
    "status": "ASSIGNED",
    "driverId": "cmv3e50xz0004mfpoodvif5xt",
    "vehicleId": "cmv3e50ym0005mfpodl812ve7",
    "driver": {
      "id": "cmv3e50xz0004mfpoodvif5xt",
      "name": "Venkatesh Rao",
      "phone": "+91 99887 76655",
      "status": "ON_TRIP"
    },
    "vehicle": {
      "id": "cmv3e50ym0005mfpodl812ve7",
      "registrationNumber": "KA 01 EF 9876",
      "type": "Heavy Truck",
      "status": "IN_TRANSIT"
    }
  },
  "message": "Dispatch assignment completed successfully."
}
```

**Conflict Responses (409 Conflict):**
- Driver already claimed:
  `{ "success": false, "message": "Driver 'Venkatesh Rao' is currently unavailable (status: 'ON_TRIP', expected 'AVAILABLE')." }`
- Vehicle already claimed:
  `{ "success": false, "message": "Vehicle 'KA 01 EF 9876' is currently unavailable (status: 'IN_TRANSIT', expected 'AVAILABLE')." }`
- Shipment ineligible:
  `{ "success": false, "message": "Shipment 'TRK-2953' cannot be assigned because its current status is 'ASSIGNED' (only 'CREATED' shipments are eligible for dispatch)." }`

---

### 6. Activity API

#### `GET /api/activity`
List historical audit events with pagination, filtering, searching, and sorting.

**Query Parameters:**
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `page` | Integer | `1` | Page number (>= 1) |
| `limit` | Integer | `10` | Records per page (1 – 100) |
| `type` | Enum | - | Filter by `ActivityType`: `SHIPMENT_CREATED`, `STATUS_CHANGE`, `DRIVER_ASSIGNED`, `DELIVERY_COMPLETED`, `VEHICLE_ALERT`, `SYSTEM_NOTICE` |
| `shipmentId` | String | - | Filter by associated shipment CUID |
| `driverId` | String | - | Filter by associated driver CUID |
| `vehicleId` | String | - | Filter by associated vehicle CUID |
| `search` | String | - | Text search matching `description`, `actor`, tracking number, driver name, or vehicle registration |
| `sort` / `order` | String | `desc` | Sort order: `desc` / `newest` (newest first) or `asc` / `oldest` (oldest first) |

**Example Request:**
```
GET /api/activity?page=1&limit=5&type=DRIVER_ASSIGNED&sort=desc
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "cmv3e518r000pmfpow8j8h9k6",
      "type": "DRIVER_ASSIGNED",
      "description": "Driver Venkatesh Rao and Vehicle KA 01 EF 9876 assigned to Shipment TRK-2953",
      "actor": "Dispatcher Ananya",
      "metadata": {
        "shipmentId": "cmv3e50x90001mfpoi84yzltc",
        "trackingNumber": "TRK-2953",
        "driverName": "Venkatesh Rao",
        "vehicleRegistration": "KA 01 EF 9876"
      },
      "createdAt": "2026-10-11T05:36:50.012Z",
      "shipment": {
        "id": "cmv3e50x90001mfpoi84yzltc",
        "trackingNumber": "TRK-2953",
        "origin": "Bengaluru Hub",
        "destination": "Hyderabad Central",
        "status": "ASSIGNED",
        "priority": "HIGH"
      },
      "driver": {
        "id": "cmv3e50xz0004mfpoodvif5xt",
        "name": "Venkatesh Rao",
        "phone": "+91 99887 76655",
        "status": "ON_TRIP"
      },
      "vehicle": {
        "id": "cmv3e50ym0005mfpodl812ve7",
        "registrationNumber": "KA 01 EF 9876",
        "type": "Heavy Truck",
        "status": "IN_TRANSIT"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 1,
    "totalPages": 1
  }
}
```

#### `GET /api/activity/:id`
Fetch a single activity event by its database ID with associated shipment, driver, and vehicle relationships.

---

### 7. Dashboard Summary API

#### `GET /api/dashboard/summary`
Returns live operational key performance indicators (KPIs) calculated directly from PostgreSQL using aggregation functions (`count()` and `groupBy()`).

**KPI Metric Definitions:**
- **`shipments.total`**: Total number of registered shipments.
- **`shipments.byStatus`**: Breakdown count by lifecycle state (`CREATED`, `ASSIGNED`, `IN_TRANSIT`, `DELAYED`, `DELIVERED`).
- **`shipments.delayed`**: Total count of currently delayed shipments.
- **`shipments.delivered`**: Total count of successfully completed deliveries.
- **`fleet.drivers`**: Driver headcount and status breakdown (`available`, `onTrip`, `offDuty`).
- **`fleet.vehicles`**: Vehicle fleet count and operational status breakdown (`available`, `inTransit`, `maintenance`, `offDuty`).
- **`dispatch.inTransitOrAssigned`**: Shipments currently in execution (`ASSIGNED` or `IN_TRANSIT`).
- **`dispatch.awaitingDispatch`**: Shipments in `CREATED` status that have not yet had a driver or vehicle assigned.
- **`dispatch.activeAssignments`**: Active shipments (`ASSIGNED`, `IN_TRANSIT`, `DELAYED`) holding an assigned driver and vehicle.
- **`activity.total`**: Total audit events recorded.
- **`activity.recentEvents`**: The 5 most recent activity events with linked entity summaries.

**Example Request:**
```
GET /api/dashboard/summary
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "shipments": {
      "total": 5,
      "byStatus": {
        "CREATED": 2,
        "ASSIGNED": 2,
        "IN_TRANSIT": 0,
        "DELAYED": 0,
        "DELIVERED": 1
      },
      "delayed": 0,
      "delivered": 1
    },
    "fleet": {
      "drivers": {
        "total": 4,
        "available": 1,
        "onTrip": 3,
        "offDuty": 0
      },
      "vehicles": {
        "total": 4,
        "available": 1,
        "inTransit": 2,
        "maintenance": 1,
        "offDuty": 0
      }
    },
    "dispatch": {
      "inTransitOrAssigned": 2,
      "awaitingDispatch": 2,
      "activeAssignments": 2
    },
    "activity": {
      "total": 11,
      "recentEvents": [
        {
          "id": "cmv3e518r000pmfpow8j8h9k6",
          "type": "DRIVER_ASSIGNED",
          "description": "Driver Contested Driver Manoj and Vehicle TN 99 CONCUR 1 assigned to Shipment TRK-5512",
          "actor": "Race User 2",
          "createdAt": "2026-10-11T05:36:50.012Z",
          "shipment": {
            "id": "cmv3e5178000omfpoa92m81za",
            "trackingNumber": "TRK-5512",
            "origin": "Erode",
            "destination": "Chennai",
            "status": "ASSIGNED"
          },
          "driver": {
            "id": "cmv3e515s000mmfpofr6t06ld",
            "name": "Contested Driver Manoj"
          },
          "vehicle": {
            "id": "cmv3e5168000nmfpoxxxvudes",
            "registrationNumber": "TN 99 CONCUR 1",
            "type": "Van"
          }
        }
      ]
    }
  }
}
```

---

## Error Response Format

All error responses return uniform JSON:

```json
{
  "success": false,
  "message": "Descriptive, safe client error message"
}
```

### Common HTTP Status Codes
- `400 Bad Request`: Missing required fields, invalid enum, invalid page/limit range, invalid status transition, or malformed JSON.
- `404 Not Found`: Entity not found for the requested ID, or unknown endpoint.
- `409 Conflict`: Unique constraint violation or dispatch assignment conflict (e.g. driver or vehicle already claimed).
- `500 Internal Server Error`: Unexpected unhandled error (stack traces hidden in non-development environments).

---

## Database Seeding & Demo Data Workflow

### How to Run Seeding
```bash
# Using npm script:
npm run prisma:seed

# Or directly with Prisma CLI:
npx prisma db seed
```

### Safety & Idempotency Guarantees
1. **Zero Destructive Commands**:
   The script does **not** truncate tables, run `prisma migrate reset`, or drop database schemas.
2. **Deterministic Upsert Reconciliation**:
   - **Drivers**: Identified and matched by unique `licenseNumber`.
   - **Vehicles**: Identified and matched by unique `registrationNumber`.
   - **Shipments**: Identified and matched by unique `trackingNumber`.
   - **Activities**: Identified and matched by deterministic primary keys (`seed_act_001` through `seed_act_016`).
3. **Safe Rerunning**:
   Executing the seed script multiple times will safely update existing demo records in-place without creating duplicate entries or disturbing user-created test records.
4. **Dispatch Invariant Protection**:
   The seeded assignments strictly adhere to the database partial unique indexes (`shipments_active_driver_unique_idx` and `shipments_active_vehicle_unique_idx`):
   - Exactly 5 active shipments exist (`TRK-1001`, `TRK-1003`, `TRK-1004`, `TRK-1006`, `TRK-1011`).
   - Each active shipment references a unique driver and vehicle.
   - Driver statuses (`ON_TRIP`) and vehicle statuses (`IN_TRANSIT`) are synchronized with their assignments.

### Verifying Seed Data via APIs
- **Dashboard Overview**: `GET http://localhost:5000/api/dashboard/summary`
- **Shipments List**: `GET http://localhost:5000/api/shipments?page=1&limit=15`
- **Fleet Drivers**: `GET http://localhost:5000/api/drivers?limit=10`
- **Fleet Vehicles**: `GET http://localhost:5000/api/vehicles?limit=10`
- **Activity Feed**: `GET http://localhost:5000/api/activity?limit=20`

---

## Frontend-to-Backend Data Mapping Reference

To prepare for future frontend integration without altering database conventions, review the mapping between the React client's in-memory mock data and the PostgreSQL Prisma backend API models.

### 1. Shipment Entity Mapping

| Concept | Client Mock Data (`client/src/data/shipments.js`) | Backend Model (`server/prisma/schema.prisma`) | Adapter Recommendation |
| :--- | :--- | :--- | :--- |
| Primary ID | `id: 'TRK-1001'` | `id: 'cuid...'` (UUID/CUID) | Keep backend `id` as entity key; display `trackingNumber` in UI. |
| Tracking Number | `id: 'TRK-1001'` | `trackingNumber: 'TRK-1001'` | Map `item.trackingNumber` to client display. |
| Origin / Destination | `origin`, `destination` | `origin`, `destination` | Direct match. |
| Status | Title Case: `'In Transit'`, `'Delivered'`, `'Delayed'`, `'Created'`, `'Assigned'` | Uppercase Enum: `IN_TRANSIT`, `DELIVERED`, `DELAYED`, `CREATED`, `ASSIGNED` | **Frontend Adapter**: Format uppercase enum with status badge helper (`s.toLowerCase().replace('_', ' ')`). |
| Priority | Capitalized: `'High'`, `'Medium'`, `'Low'` | Uppercase Enum: `HIGH`, `MEDIUM`, `LOW` | **Frontend Adapter**: Normalize case in badge component. |
| Weight | `weight: '4.2 Ton'` | `weight: '4.2 Ton'` | Direct match. |
| Estimated Time (ETA) | `eta: '2026-10-11T...'` | `estimatedDelivery: '2026-10-11T...'` | **Frontend Adapter**: Map `estimatedDelivery` $\rightarrow$ `eta`. |
| Actual Delivery | Not present in mock | `actualDelivery: '2026-10-11T...'` | Available on delivered shipments for arrival timestamps. |
| Linked Driver | `driverId: 'DRV-001'` | `driverId: '...'` + `driver: { name, phone, status }` | Backend provides both ID and expanded relation object. |
| Linked Vehicle | `vehicleId: 'VEH-001'` | `vehicleId: '...'` + `vehicle: { registrationNumber, type, status }` | Backend provides both ID and expanded relation object. |

### 2. Driver Entity Mapping

| Concept | Client Mock Data (`client/src/data/drivers.js`) | Backend Model (`server/prisma/schema.prisma`) | Adapter Recommendation |
| :--- | :--- | :--- | :--- |
| ID | `id: 'DRV-001'` | `id: 'cuid...'` | Client uses database ID. |
| Name / Base City | `name`, `baseCity` | `name`, `baseCity` | Direct match. |
| Phone Number | `phone: '+91 98765 43210'` | `phone: '+91 98765 43210'` | Direct match. |
| License Number | `licenseNo: 'TN-0420150012345'` | `licenseNumber: 'TN-0420150012345'` | **Frontend Adapter**: Map `licenseNumber` $\rightarrow$ `licenseNo`. |
| Status | Lowercase snake_case: `'available'`, `'on_trip'`, `'off_duty'` | Uppercase Enum: `AVAILABLE`, `ON_TRIP`, `OFF_DUTY` | **Frontend Adapter**: Map `status.toLowerCase()`. |
| Rating / Deliveries | `rating: 4.8`, `completedDeliveries: 34` | `rating: 4.8`, `completedDeliveries: 34` | Direct match. |
| Experience | `experience: '6 Years'` | `experience: '6 Years'` | Direct match. |

### 3. Vehicle Entity Mapping

| Concept | Client Mock Data (`client/src/data/vehicles.js`) | Backend Model (`server/prisma/schema.prisma`) | Adapter Recommendation |
| :--- | :--- | :--- | :--- |
| ID | `id: 'VEH-001'` | `id: 'cuid...'` | Client uses database ID. |
| Registration Plate | `regNumber: 'TN 04 AB 1234'` | `registrationNumber: 'TN 04 AB 1234'` | **Frontend Adapter**: Map `registrationNumber` $\rightarrow$ `regNumber`. |
| Vehicle Type | `type: 'Truck'` | `type: 'Semi-Truck'` | Direct string match. |
| Capacity | `capacity: '10 Ton'` | `capacity: '10 Ton'` | Direct string match. |
| Status | Lowercase: `'available'`, `'in_transit'`, `'maintenance'`, `'off_duty'` | Uppercase Enum: `AVAILABLE`, `IN_TRANSIT`, `MAINTENANCE`, `OFF_DUTY` | **Frontend Adapter**: Map `status.toLowerCase()`. |
| Fuel Level | `fuelLevel: 72` (Integer %) | `fuelLevel: 72` | Direct match. |
| Current Location | `currentLocation: 'Coimbatore Hwy'` | `currentLocation: 'Coimbatore Highway'` | Direct match. |
| Last Service Date | `lastServiceDate: '...'` | `lastServiceDate: '...'` | Direct match. |
| Last Updated | `lastUpdated: '...'` | `updatedAt: '...'` | **Frontend Adapter**: Map `updatedAt` $\rightarrow$ `lastUpdated`. |
| Notes | `notes: '...'` | `notes: '...'` | Direct match. |

### 4. Activity Entity Mapping

| Concept | Client Mock Data (`client/src/data/activities.js`) | Backend Model (`server/prisma/schema.prisma`) | Adapter Recommendation |
| :--- | :--- | :--- | :--- |
| ID | `id: 'ACT-001'` | `id: 'cuid...'` | Direct match. |
| Event Type | Lowercase: `'shipment_created'`, `'status_change'`, `'driver_assigned'`, `'delivery_completed'`, `'vehicle_alert'` | Uppercase Enum: `SHIPMENT_CREATED`, `STATUS_CHANGE`, `DRIVER_ASSIGNED`, `DELIVERY_COMPLETED`, `VEHICLE_ALERT`, `SYSTEM_NOTICE` | **Frontend Adapter**: Map `type.toLowerCase()`. |
| Description / Text | `message: '...'` | `description: '...'` | **Frontend Adapter**: Map `description` $\rightarrow$ `message`. |
| Event Timestamp | `timestamp: '...'` | `createdAt: '...'` | **Frontend Adapter**: Map `createdAt` $\rightarrow$ `timestamp`. |
| Linked Entities | `shipmentId`, `driverId`, `vehicleId` | Foreign keys + expanded `shipment`, `driver`, `vehicle` objects | Backend provides full relations, eliminating manual client lookups. |

---

## Real-Time Socket.IO Infrastructure (Stage 5)

TrackFlow incorporates a dedicated Socket.IO server layered on top of the native Node.js HTTP server for authenticated, shipment-specific real-time telemetry and status dissemination.

### 1. HTTP Server & Socket.IO Initialization
- The Express app is wrapped with `http.createServer(app)` in [src/server.js](file:///D:/TrackFlow-Pro/server/src/server.js).
- Socket.IO is initialized on the same HTTP server via [src/socket/index.js](file:///D:/TrackFlow-Pro/server/src/socket/index.js), sharing the exact same port (`5000`) and CORS origin policy (`CLIENT_URL`, default `http://localhost:5173`, with `credentials: true`).
- On server termination (`SIGINT` or `SIGTERM`), all active Socket.IO connections are closed gracefully before the HTTP server terminates.

### 2. Socket Handshake Authentication
Every WebSocket connection undergoes mandatory JWT authentication during the initial handshake:
- **Client Handshake Payload**:
  ```javascript
  import { io } from 'socket.io-client';

  const socket = io('http://localhost:5000', {
    auth: {
      token: accessToken, // TrackFlow access JWT
    },
    transports: ['websocket', 'polling'],
  });
  ```
- **Security & Validation Rules**:
  1. The token **must** be provided in `socket.handshake.auth.token`. Query string tokens are rejected to prevent token leakage in proxy and server logs.
  2. Tokens are decoded using HMAC-SHA256 and verified via [src/utils/jwt.js](file:///D:/TrackFlow-Pro/server/src/utils/jwt.js). Expired or tampered tokens result in immediate connection rejection (`401` equivalent).
  3. The database user identity is loaded from PostgreSQL via the Prisma singleton. If the user account does not exist or has `isActive: false`, the socket is rejected.
  4. Server-verified identity (`{ id, name, email, role }`) is attached to `socket.user`. Client-supplied identity claims are never trusted.

### 3. Shipment Room Naming Convention
All live tracking channels are isolated by shipment ID:
```
shipment:<shipmentId>
```
*Example:* `shipment:seed_shp_1001` or `shipment:cuid12345678`

### 4. Shipment Room Join Event Contract
To join a shipment's live event feed, authenticated clients emit `shipment:join`:

- **Event Name**: `shipment:join`
- **Request Payload**:
  ```json
  {
    "shipmentId": "seed_shp_1001"
  }
  ```
- **Role Permission**: Restricted to `ADMIN` and `OPERATIONS` roles.
- **Server Verification**: The server queries PostgreSQL to confirm the shipment exists before admitting the socket into the room.
- **Acknowledgement (Ack Callback)**:
  - *Success*:
    ```json
    {
      "success": true,
      "room": "shipment:seed_shp_1001",
      "shipmentId": "seed_shp_1001",
      "trackingNumber": "TRK-1001",
      "status": "IN_TRANSIT"
    }
    ```
  - *Error*:
    ```json
    {
      "success": false,
      "message": "Shipment with ID 'invalid_id' not found."
    }
    ```
- **Confirmation Event**: The server also emits `shipment:joined` back to the joining socket.
- **Leave Event**: Clients emit `shipment:leave` with `{ shipmentId }` to exit the room, receiving `shipment:left`.

### 5. Reserved Real-Time Event Names
The following event names are standardized in [src/socket/events.js](file:///D:/TrackFlow-Pro/server/src/socket/events.js) for live orchestration:

| Event Name | Direction | Purpose |
| :--- | :--- | :--- |
| `shipment:join` | Client $\rightarrow$ Server | Request admission to an isolated shipment room |
| `shipment:joined` | Server $\rightarrow$ Client | Confirmation of room admission |
| `shipment:leave` | Client $\rightarrow$ Server | Request departure from an isolated shipment room |
| `shipment:left` | Server $\rightarrow$ Client | Confirmation of room departure |
| `shipment:update` | Server $\rightarrow$ Room | Broadcast lifecycle or status transition updates |
| `shipment:location` | Server $\rightarrow$ Room | Broadcast live GPS / corridor telematics updates |

### 6. Real-Time Broadcasts on Lifecycle & Dispatch Changes

#### Post-Commit Shipment Status Broadcasts
Whenever a shipment status transition is committed to PostgreSQL via `PATCH /api/shipments/:id/status`, the server broadcasts `shipment:update` exclusively to the corresponding room (`shipment:<shipmentId>`):

- **Event**: `shipment:update`
- **Emission Trigger**: Only after the atomic database transaction commits successfully.
- **Payload Shape**:
  ```json
  {
    "shipmentId": "seed_shp_1001",
    "trackingNumber": "TRK-1001",
    "previousStatus": "IN_TRANSIT",
    "status": "DELIVERED",
    "timestamp": "2026-10-11T16:15:00.000Z",
    "description": "TRK-1001 delivered at Chennai",
    "driver": {
      "id": "seed_drv_001",
      "name": "Rajesh Kumar"
    },
    "vehicle": {
      "id": "seed_veh_001",
      "registrationNumber": "TN 04 AB 1234"
    }
  }
  ```

#### Post-Commit Dispatch Assignment Broadcasts
When a shipment is assigned resources via `POST /api/dispatch/assign`, the transactional dispatch commits and immediately broadcasts `shipment:update`:

- **Event**: `shipment:update`
- **Payload Shape**:
  ```json
  {
    "shipmentId": "seed_shp_1005",
    "trackingNumber": "TRK-1005",
    "previousStatus": "CREATED",
    "status": "ASSIGNED",
    "timestamp": "2026-10-11T16:15:00.000Z",
    "description": "Driver Rajesh Kumar and Vehicle TN 04 AB 1234 assigned to Shipment TRK-1005",
    "driver": {
      "id": "seed_drv_001",
      "name": "Rajesh Kumar",
      "phone": "+91 98765 43210"
    },
    "vehicle": {
      "id": "seed_veh_001",
      "registrationNumber": "TN 04 AB 1234",
      "type": "Semi-Truck"
    }
  }
  ```

---

### 7. Controlled Simulated GPS Telemetry

TrackFlow features a bounded, controlled GPS simulation service for active transit corridor demonstration.

> [!NOTE]
> **SIMULATED TELEMETRY ONLY**: This is a development demonstration generating deterministic coordinates along South Indian transit corridors (e.g. Coimbatore, Chennai, Bengaluru, Kochi, Madurai, Salem). It is **not** connected to physical GPS hardware or real vehicle sensors. All telemetry packets include `source: "SIMULATED"`.

#### Simulation Rules
1. **Eligible Shipments**: Emitted **only** for shipments currently in `IN_TRANSIT` or `DELAYED` status.
2. **Room Scoped**: Emitted strictly to `shipment:<shipmentId>` rooms with active subscribers.
3. **Zero Database Writes**: Transient GPS coordinates are strictly in-memory and are never written to PostgreSQL.
4. **Lifecycle Cleanup**: Cleans up automatically when a shipment transitions into `DELIVERED` or is unassigned. Timers are cleanly canceled during server shutdown.

#### Event Payload (`shipment:location`)
```json
{
  "shipmentId": "seed_shp_1001",
  "trackingNumber": "TRK-1001",
  "status": "IN_TRANSIT",
  "latitude": 11.45892,
  "longitude": 77.41284,
  "speedKmh": 58,
  "heading": 68,
  "timestamp": "2026-10-11T16:15:05.000Z",
  "source": "SIMULATED",
  "origin": "Coimbatore",
  "destination": "Chennai"
}
```

#### Configuration Options
Configure via `.env`:
| Environment Variable | Default | Description |
| :--- | :--- | :--- |
| `GPS_SIMULATOR_ENABLED` | `true` | Set to `false` to disable the background simulation loop |
| `GPS_SIMULATOR_INTERVAL_MS` | `5000` | Telemetry loop interval in milliseconds (min: 2000ms) |





