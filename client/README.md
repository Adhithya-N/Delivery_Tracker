# TrackFlow Frontend Client

TrackFlow is a real-time logistics and shipment orchestration user interface built with React 19, Vite, Tailwind CSS, React Router, and Socket.IO Client.

---

## Getting Started

### Prerequisites
- Node.js v18+ (tested on Node v20/v24)
- Running TrackFlow backend on `http://localhost:5000`

### Setup & Run
```bash
# Install dependencies (includes socket.io-client)
npm install

# Start Vite development server
npm run dev
```

The application runs at `http://localhost:5173`.

---

## Real-Time Socket.IO Integration (Stage 5)

### 1. Connection & Origin Derivation
- Socket client is implemented in [src/services/socket.js](file:///D:/TrackFlow-Pro/client/src/services/socket.js).
- Target origin is derived automatically from `VITE_API_BASE_URL` (defaulting to `http://localhost:5000`), stripping `/api` to target the WebSocket server.
- The JWT access token is supplied strictly via the handshake payload:
  ```javascript
  io(origin, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
  ```
- Tokens are never exposed in query parameters.

### 2. Lifecycle & Context Management
- [src/context/SocketContext.jsx](file:///D:/TrackFlow-Pro/client/src/context/SocketContext.jsx) wraps the application inside `<AuthProvider>`.
- The socket connects **only** when an authenticated session exists (`token` and `isAuthenticated: true`).
- On logout or token expiration, the connection disconnects cleanly, avoiding stale listeners or background reconnections.
- Temporary socket connection hiccups do not destroy the REST session.

### 3. Shipment Room Subscriptions
Components subscribe to live shipment telemetry and status events using the `useShipmentRoom` hook:
```jsx
import { useShipmentRoom } from '../context/SocketContext';

function ShipmentViewer({ shipmentId }) {
  const { isJoined, lastUpdate, lastLocation, connectionStatus } = useShipmentRoom(shipmentId);

  // lastUpdate contains real-time lifecycle changes: { status, driver, vehicle, timestamp }
  // lastLocation contains simulated GPS coordinates: { latitude, longitude, speedKmh, heading, source: 'SIMULATED' }
}
```

### 4. UI Real-Time Features
- **TopBar Connection Indicator**: Displays live connection status (Green = Live, Amber = Syncing, Gray = Offline).
- **ShipmentDrawer Updates**: Dynamically reflects status and driver/vehicle assignments without requiring a page refresh.
- **Simulated GPS Telemetry Panel**: Displays simulated transit coordinates, speed, heading, and corridor metadata for shipments in `IN_TRANSIT` or `DELAYED`.
- **Dashboard Synchronization**: Updates trigger automatic KPI and activity feed invalidation.

> [!NOTE]
> All telemetry coordinates are labeled with `source: "SIMULATED"` as a development demonstration.
