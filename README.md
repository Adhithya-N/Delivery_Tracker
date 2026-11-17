# TrackFlow

TrackFlow is an enterprise-grade real-time logistics and shipment orchestration platform. It provides freight corridor visibility, dispatch management, live GPS telemetry streaming, driver and vehicle fleet tracking, and automated lifecycle audit trails.

---

## Key Features

- **Live Operations Dashboard**: High-level KPIs, real-time shipment counters, fleet utilization, and recent shipment activity streams.
- **Real-Time GPS Telemetry**: Live vehicle location and speed tracking using authenticated Socket.IO rooms and waypoint simulation across South Indian transit corridors.
- **Shipments Registry**: Full lifecycle tracking across 5 authoritative states (`CREATED`, `ASSIGNED`, `IN_TRANSIT`, `DELAYED`, `DELIVERED`) with server-side pagination, status/priority filtering, and text search.
- **Transactional Dispatch**: Concurrency-safe dispatch assignment preventing double-booking of drivers and commercial vehicles via atomic PostgreSQL transactions and partial unique constraints.
- **Driver & Vehicle Registries**: Commercial fleet management tracking driver availability, ratings, and vehicle maintenance status with relationship-aware detail drawers.
- **Operational Audit Log**: Immutable system activity trail capturing domain events, status transitions, driver assignments, and vehicle alerts.
- **Persistent User Preferences**: User-scoped UI customizations (table density, notification alert toggles) and read/unread notification tracking persisted across sessions.
- **Asynchronous Event Processing**: Transactional outbox relay publishing domain events to RabbitMQ topic exchanges with dead-letter queue (DLQ) error handling and idempotent consumer processing.
- **Resilient Caching & Rate Limiting**: Redis-backed sliding-window rate limiting (with fail-open in-memory fallback) and cached dashboard KPI summaries.

---

## Technology Stack

| Component | Technology | Version | Description |
| :--- | :--- | :--- | :--- |
| **Frontend** | React, Vite, Tailwind CSS, React Router | React 19, Vite 6, Tailwind 4, Router 7 | Responsive single-page application |
| **Backend API** | Node.js, Express, Socket.IO | Node 20+, Express 4.21, Socket.IO 4.8 | REST API & WebSocket server |
| **Database & ORM** | PostgreSQL, Prisma ORM | PostgreSQL 15+, Prisma 6.4 | Relational persistence with transactional outbox |
| **Cache & Limiting** | Redis, ioredis | Redis 7.2, ioredis 6.0 | Dashboard caching and sliding-window rate limiter |
| **Message Broker** | RabbitMQ, amqplib | RabbitMQ 3.13, amqplib 2.2 | Topic exchange, retry queue, DLX/DLQ |
| **Authentication** | JWT, bcryptjs | jsonwebtoken 9.0, bcryptjs 3.0 | Stateless tokens, RBAC (`ADMIN`, `OPERATIONS`) |
| **Containerization** | Docker, Docker Compose, Nginx | Multi-stage Dockerfile | Containerized development and runtime services |

---

## System Architecture

```
                       +---------------------------------------+
                       |        React 19 Frontend Client       |
                       |    (Port 5173 - Nginx / Vite dev)     |
                       +-------------------+-------------------+
                                           |
                HTTP REST (JSON)           |         WebSocket (JWT Auth)
                Port: 5000                 |         Port: 5000
                                           v
                       +---------------------------------------+
                       |       Express 4.21 Backend API        |
                       | (Routes -> Controllers -> Services)   |
                       +-------+-----------+-----------+-------+
                               |           |           |
                 Prisma / SQL  |  ioredis  |   AMQP    | Socket.IO
                 Port: 5432    | Port:6379 | Port:5672 | Rooms
                               v           v           v
                    +--------------+ +-----------+ +---------------+
                    |  PostgreSQL  | |   Redis   | |   RabbitMQ    |
                    | (Host System)| | (Cache &  | | (Topic Exch,  |
                    |              | |  Limiting)| |  DLQ, Retry)  |
                    +--------------+ +-----------+ +-------+-------+
                                                           |
                                                           v
                                                   +---------------+
                                                   | Notification  |
                                                   | Consumer      |
                                                   +---------------+
```

### Component Responsibilities

1. **Frontend (`client/`)**:
   - Single-page application rendering dashboard, registries, drawers, and modal workflows.
   - Manages user session state via `AuthContext` and live WebSocket rooms via `SocketContext`.
   - Isolates UI preferences and notification read states using user-scoped `localStorage`.
   - Interacts with backend exclusively via typed API service modules (`services/*Api.js`).

2. **Backend API (`server/`)**:
   - Implements layered architecture: routes, controllers, services, database models, and error handlers.
   - Enforces authentication (`authenticate`) and role-based authorization (`authorize`).
   - Manages real-time Socket.IO lifecycle, room authorization, and simulated GPS telemetry streaming.
   - Executes atomic multi-entity dispatch transactions using Prisma (`prisma.$transaction`).
   - Operates background Outbox Relay daemon polling for pending events and publishing to RabbitMQ.
   - Runs background Notification Consumer worker deduplicating events against PostgreSQL.

3. **PostgreSQL**:
   - Authoritative relational data store for Users, Shipments, Drivers, Vehicles, Activities, OutboxEvents, and ProcessedEvents.
   - Enforces partial unique indexes to guarantee double-booking prevention on active trips.

4. **Redis**:
   - In-memory cache for `GET /api/dashboard/summary` (60s TTL) with cache invalidation on mutations.
   - Sliding-window rate limiter preventing brute-force login attempts and API request flooding.

5. **RabbitMQ**:
   - Decoupled asynchronous message broker operating durable topic exchange (`trackflow.events`), delayed retry queue, and dead letter queue (`trackflow.notifications.dlq`).

---

## Authentication & Role-Based Access Control (RBAC)

TrackFlow uses JSON Web Tokens (JWT) passed via the `Authorization: Bearer <token>` header for HTTP requests and via `socket.handshake.auth.token` for WebSocket handshakes.

### User Roles

| Role | Permissions |
| :--- | :--- |
| `ADMIN` | Full access to all endpoints, shipment creation, lifecycle transitions, dispatch execution, and fleet management. |
| `OPERATIONS` | Access to operational workspaces, dispatch execution, driver/vehicle registries, and live telemetry rooms. |

---

## Local Development Setup

### Prerequisites

- Node.js v20+ (LTS) and npm
- Docker Desktop with Compose support
- PostgreSQL 15+ running on host port `5432` (or reachable via connection string)

### 1. Environment Configuration

Copy the example environment files and configure credentials (never commit sensitive secrets):

```bash
# Server configuration
cp server/.env.example server/.env

# Client configuration
cp client/.env.example client/.env
```

Key environment variables:
- `PORT`: Backend HTTP port (default: `5000`)
- `CLIENT_URL`: Allowed CORS origin (default: `http://localhost:5173`)
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgresql://user:pass@localhost:5432/trackflow_db`)
- `JWT_SECRET`: Secure string used for signing authentication tokens
- `REDIS_URL`: Redis connection string (e.g. `redis://:password@localhost:6379`)
- `RABBITMQ_URL`: RabbitMQ connection string (e.g. `amqp://user:password@localhost:5672`)
- `SEED_ADMIN_PASSWORD`: Default password for the seed administrator account
- `SEED_OPS_PASSWORD`: Default password for the seed operations account

### 2. Database Migration & Seeding

```bash
cd server
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
```

### 3. Docker Services (Recommended)

To run all background infrastructure and containerized services:

```bash
# Start all services (client, server, redis, rabbitmq) in background
docker compose up -d

# Check service health
docker compose ps

# View server logs
docker compose logs -f server

# Stop all containers
docker compose down
```

### 4. Running Locally Without Docker

```bash
# Start backend server
cd server
npm install
npm run dev

# In a separate terminal, start frontend client
cd client
npm install
npm run dev
```

The frontend client will be accessible at `http://localhost:5173` and the backend API at `http://localhost:5000`.

---

## Health & Monitoring Endpoints

The backend provides a comprehensive health diagnostic endpoint:

```http
GET http://localhost:5000/api/health
```

**Sample Response (`200 OK`):**
```json
{
  "status": "healthy",
  "timestamp": "2026-11-17T16:17:56.120Z",
  "dependencies": {
    "postgres": "connected",
    "redis": "connected",
    "rabbitmq": "connected"
  }
}
```

If any critical dependency becomes unreachable, the endpoint responds with `503 Service Unavailable` detailing which subsystem is degraded while the application continues to fail-open gracefully where possible.

---

## License

This project is proprietary and confidential. All rights reserved.
