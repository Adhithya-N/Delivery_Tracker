import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import authApi from '../services/authApi';
import { getStoredToken, setStoredToken, removeStoredToken } from '../services/api';

export const AuthContext = createContext(null);

/**
 * Authentication Context Provider.
 * Manages user identity, JWT token persistence, session validation, and logout.
 *
 * Security Note:
 * Tokens are persisted in browser localStorage for bearer token API compatibility.
 * LocalStorage tokens are accessible to client JavaScript and are exposed if an XSS vulnerability occurs.
 * This is not equivalent to an HttpOnly cookie.
 */
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Clear authentication state locally
  const clearAuth = useCallback(() => {
    removeStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  // Validate persisted token on initial app load
  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      const persistedToken = getStoredToken();
      if (!persistedToken) {
        if (isMounted) {
          setUser(null);
          setToken(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const userData = await authApi.getMe();
        if (isMounted) {
          setUser(userData);
          setToken(persistedToken);
        }
      } catch {
        // Token is invalid, expired, or account was deleted
        if (isMounted) {
          clearAuth();
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [clearAuth]);

  // Listen for unauthorized 401 events dispatched by api.js
  useEffect(() => {
    function handleUnauthorizedEvent() {
      clearAuth();
    }

    window.addEventListener('trackflow:unauthorized', handleUnauthorizedEvent);
    return () => {
      window.removeEventListener('trackflow:unauthorized', handleUnauthorizedEvent);
    };
  }, [clearAuth]);

  // Login handler
  const login = useCallback(async (email, password) => {
    const data = await authApi.login({ email, password });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  // Registration handler
  const register = useCallback(async (name, email, password) => {
    const res = await authApi.register({ name, email, password });
    // Note: Backend registration assigns OPERATIONS role and does not issue a JWT.
    // User must log in after registering.
    return res;
  }, []);

  // Logout handler
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Best-effort logout; clear local state regardless of network response
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      register,
      logout,
    }),
    [user, token, isLoading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to consume AuthContext.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
