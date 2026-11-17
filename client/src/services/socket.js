import { io } from 'socket.io-client';

/**
 * Derive the WebSocket server origin safely from the configured REST API base URL.
 * Strips any subpaths such as '/api' to target the root HTTP origin.
 *
 * @returns {string} Origin URL (e.g., 'http://localhost:5000')
 */
export function getSocketOrigin() {
  const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
  try {
    const url = new URL(base, window.location.origin);
    return url.origin;
  } catch {
    return 'http://localhost:5000';
  }
}

let socketInstance = null;
let currentToken = null;

/**
 * Retrieve or initialize the singleton Socket.IO client instance.
 * Credentials are supplied strictly via the handshake auth object (never query parameters).
 *
 * @param {string} token - Valid JWT access token
 * @returns {import('socket.io-client').Socket | null}
 */
export function getSocket(token) {
  if (!token) {
    disconnectSocket();
    return null;
  }

  // Reuse existing socket if token has not changed and socket is connected/connecting
  if (socketInstance && currentToken === token) {
    return socketInstance;
  }

  // If token changed, cleanly disconnect prior instance first
  if (socketInstance) {
    disconnectSocket();
  }

  const origin = getSocketOrigin();
  currentToken = token;

  socketInstance = io(origin, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 5000,
    timeout: 10000,
  });

  return socketInstance;
}

/**
 * Cleanly disconnect the active Socket.IO connection and remove references.
 */
export function disconnectSocket() {
  if (socketInstance) {
    try {
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
    } catch {
      // Ignore disconnect errors
    } finally {
      socketInstance = null;
      currentToken = null;
    }
  }
}
