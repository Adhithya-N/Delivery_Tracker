import { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getSocket, disconnectSocket } from '../services/socket';

const SocketContext = createContext(null);

/**
 * SocketProvider manages the global authenticated Socket.IO connection lifecycle.
 * Connects only when an authenticated session exists and disconnects on logout or session expiry.
 */
export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected'); // 'connected' | 'connecting' | 'disconnected' | 'error'
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    if (!isAuthenticated || !token) {
      disconnectSocket();
      if (isMountedRef.current) {
        setSocket(null);
        setConnectionStatus('disconnected');
      }
      return;
    }

    setConnectionStatus('connecting');
    const s = getSocket(token);
    setSocket(s);

    if (!s) return;

    if (s.connected) {
      setConnectionStatus('connected');
    }

    const onConnect = () => {
      if (isMountedRef.current) setConnectionStatus('connected');
    };

    const onDisconnect = () => {
      if (isMountedRef.current) setConnectionStatus('disconnected');
    };

    const onConnectError = (err) => {
      if (isMountedRef.current) {
        console.warn('[Socket.IO Notice] Connection handshake attempt:', err?.message || err);
        setConnectionStatus('error');
      }
    };

    const onReconnectAttempt = () => {
      if (isMountedRef.current) setConnectionStatus('connecting');
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('connect_error', onConnectError);
    s.io.on('reconnect_attempt', onReconnectAttempt);

    return () => {
      isMountedRef.current = false;
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('connect_error', onConnectError);
      s.io.off('reconnect_attempt', onReconnectAttempt);
    };
  }, [token, isAuthenticated]);

  const value = {
    socket,
    connectionStatus,
    isConnected: connectionStatus === 'connected',
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

/**
 * Hook to access global socket connection state.
 */
export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}

/**
 * Hook for subscribing a component to a specific shipment room (`shipment:<shipmentId>`).
 * Handles room joining, leaving, real-time status updates, and simulated GPS location streams.
 *
 * @param {string} shipmentId - Canonical shipment ID or tracking number
 * @param {object} callbacks - Optional event handlers { onUpdate, onLocation }
 * @returns {{ isJoined: boolean, lastUpdate: object | null, lastLocation: object | null, joinError: string | null, connectionStatus: string }}
 */
export function useShipmentRoom(shipmentId, { onUpdate, onLocation } = {}) {
  const { socket, connectionStatus, isConnected } = useSocket();
  const [isJoined, setIsJoined] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [lastLocation, setLastLocation] = useState(null);
  const [canonicalInfo, setCanonicalInfo] = useState({ id: null, trackingNumber: null });

  const onUpdateRef = useRef(onUpdate);
  const onLocationRef = useRef(onLocation);
  onUpdateRef.current = onUpdate;
  onLocationRef.current = onLocation;

  // Monotonic session counter to discard late async responses when shipment changes
  const sessionCountRef = useRef(0);
  const canonicalInfoRef = useRef({ id: null, trackingNumber: null });

  // Reset tracking state immediately when shipmentId changes
  useEffect(() => {
    setIsJoined(false);
    setJoinError(null);
    setLastUpdate(null);
    setLastLocation(null);
    setCanonicalInfo({ id: null, trackingNumber: null });
    canonicalInfoRef.current = { id: null, trackingNumber: null };
  }, [shipmentId]);

  // Join room when connected and valid shipmentId provided
  useEffect(() => {
    if (!socket || !isConnected || !shipmentId) {
      setIsJoined(false);
      return;
    }

    const currentId = String(shipmentId).trim();
    if (!currentId) return;

    const currentSessionId = ++sessionCountRef.current;

    // Helper to request joining the room
    const joinCurrentRoom = () => {
      socket.emit('shipment:join', { shipmentId: currentId }, (ack) => {
        // Discard late response if active shipment has changed
        if (currentSessionId !== sessionCountRef.current) return;

        if (ack && ack.success) {
          setIsJoined(true);
          setJoinError(null);
          const info = { id: ack.shipmentId || null, trackingNumber: ack.trackingNumber || null };
          setCanonicalInfo(info);
          canonicalInfoRef.current = info;
        } else if (ack && !ack.success) {
          setIsJoined(false);
          setJoinError(ack.message || 'Failed to join shipment tracking room.');
        }
      });
    };

    // Strict validator: telemetry or update MUST match this specific shipment
    const isMatchingShipment = (payload) => {
      if (!payload) return false;
      const canonical = canonicalInfoRef.current;
      return Boolean(
        (canonical.id && payload.shipmentId === canonical.id) ||
        (canonical.trackingNumber && (payload.trackingNumber === canonical.trackingNumber || payload.shipmentId === canonical.trackingNumber)) ||
        (payload.shipmentId === currentId || payload.trackingNumber === currentId)
      );
    };

    // 1. Send join request
    joinCurrentRoom();

    // 2. Listen for shipment lifecycle updates (strictly matching this shipment)
    const handleUpdate = (payload) => {
      if (currentSessionId === sessionCountRef.current && isMatchingShipment(payload)) {
        setLastUpdate(payload);
        if (typeof onUpdateRef.current === 'function') {
          onUpdateRef.current(payload);
        }
      }
    };

    // 3. Listen for simulated GPS location updates (strictly matching this shipment)
    const handleLocation = (payload) => {
      if (currentSessionId === sessionCountRef.current && isMatchingShipment(payload)) {
        setLastLocation(payload);
        if (typeof onLocationRef.current === 'function') {
          onLocationRef.current(payload);
        }
      }
    };

    // 4. Listen for server-emitted room errors
    const handleError = (errorPayload) => {
      if (currentSessionId === sessionCountRef.current) {
        if (!errorPayload?.shipmentId || errorPayload.shipmentId === currentId || errorPayload.shipmentId === canonicalInfoRef.current.id) {
          setJoinError(errorPayload.message || 'Error occurred in shipment room.');
          setIsJoined(false);
        }
      }
    };

    // 5. Automatically re-join the room upon Socket.IO reconnection
    const handleSocketConnect = () => {
      if (currentSessionId === sessionCountRef.current) {
        joinCurrentRoom();
      }
    };

    socket.on('shipment:update', handleUpdate);
    socket.on('shipment:location', handleLocation);
    socket.on('shipment:error', handleError);
    socket.on('connect', handleSocketConnect);

    return () => {
      // Invalidate active session so in-flight callbacks are ignored
      sessionCountRef.current++;

      socket.off('shipment:update', handleUpdate);
      socket.off('shipment:location', handleLocation);
      socket.off('shipment:error', handleError);
      socket.off('connect', handleSocketConnect);

      if (socket.connected) {
        socket.emit('shipment:leave', { shipmentId: currentId });
      }

      setIsJoined(false);
    };
  }, [socket, isConnected, shipmentId]);

  return {
    isJoined,
    joinError,
    lastUpdate,
    lastLocation,
    canonicalInfo,
    connectionStatus,
    isConnected,
  };
}
