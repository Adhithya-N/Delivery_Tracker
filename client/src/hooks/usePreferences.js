import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import {
  getPreferences,
  savePreferences as persistPreferences,
  resetPreferences as clearPreferences,
  DEFAULT_PREFERENCES,
} from '../services/preferenceService';

/**
 * Custom React hook for consuming and updating persistent user interface preferences.
 * Automatically ties preferences to the currently authenticated user session.
 */
export function usePreferences() {
  const { user } = useAuth();
  const userId = user?.id || user?.email || 'anonymous';

  const [preferences, setPreferences] = useState(() => getPreferences(userId));

  // Re-synchronize when authenticated user changes
  useEffect(() => {
    setPreferences(getPreferences(userId));
  }, [userId]);

  // Synchronize with custom events (in-window) and storage events (cross-tab)
  useEffect(() => {
    function handlePrefChange(e) {
      if (!e.detail?.userId || e.detail.userId === userId) {
        setPreferences(e.detail?.preferences || getPreferences(userId));
      }
    }

    function handleStorageChange(e) {
      if (e.key && e.key.startsWith('trackflow_prefs_')) {
        setPreferences(getPreferences(userId));
      }
    }

    window.addEventListener('trackflow:preferences-changed', handlePrefChange);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('trackflow:preferences-changed', handlePrefChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [userId]);

  const updateNotifications = useCallback(
    (notifPayload) => {
      const updated = persistPreferences(userId, { notifications: notifPayload });
      setPreferences(updated);
      return updated;
    },
    [userId]
  );

  const updateDensity = useCallback(
    (density) => {
      const updated = persistPreferences(userId, { tableDensity: density });
      setPreferences(updated);
      return updated;
    },
    [userId]
  );

  const resetToDefaults = useCallback(() => {
    const reset = clearPreferences(userId);
    setPreferences(reset);
    return reset;
  }, [userId]);

  return {
    preferences,
    notifications: preferences.notifications,
    tableDensity: preferences.tableDensity,
    updateNotifications,
    updateDensity,
    resetToDefaults,
  };
}

export default usePreferences;
