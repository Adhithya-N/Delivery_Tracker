# TrackFlow System Architecture

TrackFlow is an enterprise real-time logistics and shipment orchestration platform. This document details the end-to-end technical architecture, system layers, data flows, and security models.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Client ["Frontend Client (React 19 + Vite 6 + Tailwind 4)"]
        UI["UI Pages & Drawers\n(Overview, Shipments, Dispatch, Fleet, Activity, Settings)"]
        AC["AuthContext\n(Session, JWT, User)"]
        SC["SocketContext\n(Live GPS, Room Management)"]
        Prefs["Persistent Storage\n(localStorage: Prefs & Read Notifs)"]
        Services["API Services\n(shipmentApi, driverApi, vehicleApi, etc.)"]
        UI --> AC
        UI --> SC
        UI --> Prefs
        UI --> Services
    end

    subgraph Backend ["Backend API Server (Node.js 20 + Express 4.21)"]
        Routes["Express Routes (/api/*)"]
        AuthMid["Auth & RBAC Middleware\n(JWT Verification)"]
        RateMid["Sliding Window Rate Limiter\n(Redis Lua + In-Memory Fallback)"]
        CacheMid["Cache Middleware\n(GET /api/dashboard/summary)"]
        Controllers["Controllers & Business Services"]
        SocketServer["Socket.IO Server 4.8\n(Handshake Auth & Room Broker)"]
        GPS["GPS Waypoint Simulator\n(In-Memory Telemetry)"]
        OutboxRelay["Transactional Outbox Relay\n(FOR UPDATE SKIP LOCKED)"]
        Worker["Notification Consumer Worker\n(Idempotent Dedup)"]

        Routes --> RateMid
        RateMid --> AuthMid
        AuthMid --> CacheMid
        CacheMid --> Controllers
        SocketServer --> GPS
    end

    subgraph DataStore ["State & Persistence Tier"]
        PG[("PostgreSQL 15+\n(Relational DB & Outbox Tables)")]
        RedisDB[("Redis 7.2\n(Cache & Rate Limiting)")]
        RabbitMQBroker[("RabbitMQ 3.13\n(Topic Exchange & DLQ)")]
    end

    Services -->|HTTP REST / Bearer JWT| Routes
    SC -->|WebSocket / Handshake Auth| SocketServer
    Controllers -->|Prisma Client / Transactions| PG
    RateMid <-->|Atomic Redis Scripts| RedisDB
    CacheMid <-->|Cached Summaries| RedisDB
    OutboxRelay -->|Poll Unprocessed Events| PG
    OutboxRelay -->|Publish Domain Events| RabbitMQBroker
    Worker <-->|Consume & Deduplicate| RabbitMQBroker
    Worker -->|Record Processed Events| PG
```

---

## 2. Frontend Architecture

### Component Hierarchy & Provider Tree
The client provider hierarchy is minimalist, decoupled from any mock state, and strictly typed around core requirements:

```jsx
<BrowserRouter>
  <AuthProvider>
    <SocketProvider>
      <Routes>
        {/* Public authentication views */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Authenticated Application Shell */}
        <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'OPERATIONS']}><AppLayout /></ProtectedRoute>}>
          <Route index element={<OverviewPage />} />
          <Route path="fleet" element={<Navigate to="/vehicles" replace />} />
          <Route path="shipments" element={<ShipmentsPage />} />
          <Route path="dispatch" element={<DispatchPage />} />
          <Route path="drivers" element={<DriversPage />} />
          <Route path="vehicles" element={<VehiclesPage />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </SocketProvider>
  </AuthProvider>
</BrowserRouter>
```

### Remaining Core React Providers & Hooks

| Provider / Hook | Location | Responsibility |
| :--- | :--- | :--- |
| `<AuthProvider>` | `src/context/AuthContext.jsx` | Manages authenticated user session, JWT storage, silent session restoration (`GET /api/auth/me`), and logout. |
| `useAuth()` | `src/hooks/useAuth.js` | Custom hook exposing `{ user, token, isAuthenticated, login, logout }`. |
| `<SocketProvider>` | `src/context/SocketContext.jsx` | Manages live WebSocket lifecycle. Automatically connects on valid JWT; cleanly closes on logout. |
| `useSocket()` | `src/hooks/useSocket.js` | Direct access to initialized Socket.IO instance and connection state. |
| `useShipmentRoom(id)` | `src/hooks/useShipmentRoom.js` | Joins a shipment room (`shipment:<id>`), captures `shipment:location` and `shipment:update`, and leaves on unmount. |
| `usePreferences()` | `src/hooks/usePreferences.js` | Accesses persistent UI preferences (`tableDensity`, notification alert toggles) with user-scoped isolation. |
| `useNotificationState()`| `src/hooks/useNotificationState.js`| Manages activity notification read/unread badges persisted in user-scoped `localStorage`. |

### Client-Side Decoupling Architecture
- **Zero Mock Context**: `DataContext.jsx`, `useData.js`, and mock data arrays (`client/src/data/`) have been completely removed.
- **Stateless Adaption**: Raw PostgreSQL responses are transformed for presentation components via pure adapter utilities (`src/services/apiAdapters.js`).
- **Race Condition Prevention**: Paginated views and search filters use monotonic request sequence IDs (`useRef(0)`) to ignore stale out-of-order responses.

---

## 3. Backend Layered Architecture

The Express application in `server/` enforces a strict 4-layer design pattern:

```
[ HTTP / WebSocket Request ]
           │
           ▼
[ 1. Routes & Middleware Layer ]
     - CORS & JSON Body Parsing
     - Rate Limiting (Redis Sorted-Set Lua Script)
     - Authentication & RBAC Guards (JWT)
     - Cache Interceptor (GET /api/dashboard/summary)
           │
           ▼
[ 2. Controllers Layer ]
     - Extracts parameters (req.params, req.query, req.body)
     - Formats standard JSON responses: { success: true, data: ... }
     - Delegates business logic to services
           │
           ▼
[ 3. Services Layer ]
     - Domain logic & finite state machines (e.g. Shipment status validation)
     - Atomic Transactions (`prisma.$transaction`)
     - Enforces double-booking prevention
     - Commits Outbox events
           │
           ▼
[ 4. Persistence Tier ]
     - Prisma Client ORM -> PostgreSQL
     - ioredis Client -> Redis Cache
     - amqplib Channel -> RabbitMQ Broker
```

---

## 4. Authentication & Security Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Browser
    participant API as Express API (/api/auth)
    participant DB as PostgreSQL
    participant Socket as Socket.IO Server

    User->>API: POST /api/auth/login { email, password }
    API->>DB: Query User by email
    DB-->>API: Return User & bcrypt passwordHash
    API->>API: Verify password via bcryptjs (12 rounds)
    API-->>User: HTTP 200 { token: JWT, user: { id, email, role } }

    User->>User: Store token in localStorage
    User->>API: GET /api/* with Authorization: Bearer <token>
    API->>API: Verify JWT signature & expiration
    API->>DB: Query active user state
    DB-->>API: Active confirmed
    API-->>User: HTTP 200 (Protected resource)

    User->>Socket: Connect handshake { auth: { token } }
    Socket->>Socket: Verify JWT & extract userId
    Socket->>DB: Verify user isActive
    DB-->>Socket: Confirmed
    Socket-->>User: Handshake Accepted (Socket Connected)
```

---

## 5. Live Telemetry & Socket.IO Flow

```mermaid
sequenceDiagram
    autonumber
    actor Client as Frontend Client
    participant Socket as Socket.IO Server
    participant GPS as GPS Simulator (In-Memory)
    participant DB as PostgreSQL

    Client->>Socket: emit("shipment:join", { shipmentId: "TRK-1001" })
    Socket->>DB: Verify shipment existence (by ID or trackingNumber)
    DB-->>Socket: Found: canonical ID = "seed_shp_1001"
    Socket->>Socket: socket.join("shipment:seed_shp_1001")
    Socket-->>Client: ack { success: true, room: "shipment:seed_shp_1001" }

    loop Every 5 Seconds (Only while subscribers exist)
        GPS->>GPS: Calculate next waypoint along corridor
        GPS->>Socket: broadcastShipmentLocation("seed_shp_1001", telemetry)
        Socket-->>Client: emit("shipment:location", telemetry)
    end

    Client->>Socket: emit("shipment:leave", { shipmentId: "TRK-1001" })
    Socket->>Socket: socket.leave("shipment:seed_shp_1001")
    Socket-->>Client: ack { success: true }
```

---

## 6. Transactional Outbox & Event-Driven Architecture

To guarantee that domain events are never lost and database changes are never committed without corresponding events, TrackFlow implements the **Transactional Outbox Pattern**:

```mermaid
flowchart LR
    subgraph Transaction ["Single Atomic PostgreSQL Transaction"]
        Mutation["Update Shipment Status / Dispatch Assignment"]
        Audit["Insert into Activity Log"]
        Outbox["Insert into OutboxEvent (Status: PENDING)"]
        Mutation --> Audit --> Outbox
    end

    subgraph Relay ["Background Outbox Relay Daemon"]
        Poll["Poll Outbox (FOR UPDATE SKIP LOCKED)"]
        Pub["Publish to RabbitMQ (Publisher Confirms)"]
        Ack["Mark OutboxEvent as PUBLISHED"]
        Poll --> Pub --> Ack
    end

    subgraph Messaging ["RabbitMQ Topology"]
        Exchange["trackflow.events (Topic)"]
        Queue["trackflow.notifications.queue"]
        DLQ["trackflow.notifications.dlq"]
        Retry["trackflow.notifications.retry.queue"]
        Exchange --> Queue
        Queue -->|Failures / Exceeded Retries| DLQ
        Queue -->|Temporary Backoff| Retry
        Retry -->|TTL Expired| Exchange
    end

    subgraph Consumer ["Notification Consumer Worker"]
        Dedup{"Event in processed_events?"}
        Process["Execute Notification / Audit Side-Effect"]
        Record["Insert event_id into processed_events"]
        Dedup -- No --> Process --> Record
        Dedup -- Yes --> Ignore["Discard duplicate message"]
    end

    Outbox -.-> Poll
    Pub --> Exchange
    Queue --> Consumer
```

---

## 7. Caching & Sliding-Window Rate Limiting

TrackFlow uses Redis to safeguard the backend and accelerate operational queries:

1. **Dashboard Caching (`dashboardCacheMiddleware`)**:
   - `GET /api/dashboard/summary` is cached with a 60-second TTL.
   - Responses return custom headers: `X-Cache: HIT`, `X-Cache: MISS`, or `X-Cache: BYPASS`.
   - Any write mutation to shipments, drivers, vehicles, or dispatch assignments invalidates the `trackflow:cache:dashboard:summary` cache key immediately.

2. **Sliding-Window Rate Limiting**:
   - Executed atomically in Redis using a Lua script to evaluate timestamped sorted sets.
   - General API: 120 requests / 60s window.
   - Auth routes: 20 requests / 60s window.
   - Brute-force defense: Limits failed logins per account (5 failures / 15m) and per IP (10 failures / 15m).
   - **Fail-Open Resilience**: If Redis goes offline, requests pass through to an internal `InMemorySlidingWindowStore` without interrupting application traffic.

---

## 8. Relational Data Layer (PostgreSQL & Prisma)

The relational schema is managed through Prisma ORM with 7 core models:

```mermaid
erDiagram
    User ||--o{ Activity : "actor in"
    Shipment ||--o| Driver : "assigned to"
    Shipment ||--o| Vehicle : "transported by"
    Shipment ||--o{ Activity : "audited by"
    Driver ||--o{ Activity : "subject of"
    Vehicle ||--o{ Activity : "subject of"

    User {
        String id PK
        String email UK
        String passwordHash
        String name
        Role role
        Boolean isActive
    }

    Shipment {
        String id PK
        String trackingNumber UK
        String origin
        String destination
        ShipmentStatus status
        Priority priority
        String weight
        String driverId FK
        String vehicleId FK
        DateTime estimatedDelivery
        DateTime actualDelivery
    }

    Driver {
        String id PK
        String name
        String phone
        String licenseNumber UK
        DriverStatus status
        Float rating
        Int completedDeliveries
        String experience
        String baseCity
    }

    Vehicle {
        String id PK
        String registrationNumber UK
        String type
        String capacity
        VehicleStatus status
        Int fuelLevel
        String currentLocation
        DateTime lastServiceDate
    }

    Activity {
        String id PK
        ActivityType type
        String description
        String actor
        String shipmentId FK
        String driverId FK
        String vehicleId FK
        Json metadata
        DateTime createdAt
    }

    OutboxEvent {
        String id PK
        String eventType
        String aggregateType
        String aggregateId
        Json payload
        OutboxStatus status
        Int retryCount
        DateTime createdAt
    }

    ProcessedEvent {
        String id PK
        String eventId UK
        String consumerName
        DateTime processedAt
    }
```

### Double-Booking Prevention
A partial unique PostgreSQL index guarantees that a driver or vehicle cannot be simultaneously assigned to multiple active shipments:
```sql
CREATE UNIQUE INDEX shipments_driver_id_active_idx 
ON shipments (driver_id) 
WHERE status IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');

CREATE UNIQUE INDEX shipments_vehicle_id_active_idx 
ON shipments (vehicle_id) 
WHERE status IN ('ASSIGNED', 'IN_TRANSIT', 'DELAYED');
```
Attempts to assign an already-active resource throw a unique constraint violation that the dispatch controller translates to `409 Conflict`.
