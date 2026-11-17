/**
 * Preference Service.
 * Manages persistent user interface preferences backed by browser localStorage.
 * Provides user-scoped isolation, safe defaults, corruption recovery, and app-wide sync events.
 */

export const DEFAULT_PREFERENCES = {
  notifications: {
    shipmentUpdates: true,
    dispatchAssignments: true,
    vehicleAlerts: true,
  },
  tableDensity: 'comfortable', // 'comfortable' | 'compact'
};

const STORAGE_PREFIX = 'trackflow_prefs_';

/**
 * Generate a safe, user-scoped storage key.
 * Keeps preferences isolated between different authenticated user accounts.
 *
 * @param {string} [userId] - Unique user identifier (CUID or email handle)
 * @returns {string} Scoped localStorage key
 */
export function getStorageKey(userId) {
  const safeId = userId && typeof userId === 'string' && userId.trim()
    ? userId.trim().toLowerCase().replace(/[^a-z0-9_@-]/g, '_')
    : 'anonymous';
  return `${STORAGE_PREFIX}${safeId}`;
}

/**
 * Retrieve persisted preferences for a user with safe fallback defaults.
 * Recovers gracefully from corrupted, missing, or malformed stored values.
 *
 * @param {string} [userId] - Unique user identifier
 * @returns {{ notifications: { shipmentUpdates: boolean, dispatchAssignments: boolean, vehicleAlerts: boolean }, tableDensity: string }}
 */
export function getPreferences(userId) {
  const key = getStorageKey(userId);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PREFERENCES };
    }

    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return { ...DEFAULT_PREFERENCES };
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_PREFERENCES };
    }

    // Sanitize notification booleans with safe defaults
    const notifications = {
      shipmentUpdates:
        typeof parsed.notifications?.shipmentUpdates === 'boolean'
          ? parsed.notifications.shipmentUpdates
          : DEFAULT_PREFERENCES.notifications.shipmentUpdates,
      dispatchAssignments:
        typeof parsed.notifications?.dispatchAssignments === 'boolean'
          ? parsed.notifications.dispatchAssignments
          : DEFAULT_PREFERENCES.notifications.dispatchAssignments,
      vehicleAlerts:
        typeof parsed.notifications?.vehicleAlerts === 'boolean'
          ? parsed.notifications.vehicleAlerts
          : DEFAULT_PREFERENCES.notifications.vehicleAlerts,
    };

    // Sanitize table display density
    const tableDensity =
      parsed.tableDensity === 'compact' ? 'compact' : 'comfortable';

    return { notifications, tableDensity };
  } catch (err) {
    console.warn('[PreferenceService] Stored preferences corrupted or unreadable; resetting to defaults:', err);
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Save user preferences to persistent localStorage and broadcast change event.
 *
 * @param {string} [userId] - Unique user identifier
 * @param {Object} partialPrefs - Partial preference update
 * @returns {Object} Updated full preferences
 */
export function savePreferences(userId, partialPrefs = {}) {
  const key = getStorageKey(userId);
  try {
    const current = getPreferences(userId);

    const updated = {
      notifications: {
        ...current.notifications,
        ...(partialPrefs.notifications || {}),
      },
      tableDensity:
        partialPrefs.tableDensity === 'compact'
          ? 'compact'
          : partialPrefs.tableDensity === 'comfortable'
          ? 'comfortable'
          : current.tableDensity,
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(updated));

      // Broadcast event across components in the current window
      window.dispatchEvent(
        new CustomEvent('trackflow:preferences-changed', {
          detail: { userId, preferences: updated },
        })
      );
    }

    return updated;
  } catch (err) {
    console.error('[PreferenceService] Failed to persist user preferences:', err);
    throw err;
  }
}

/**
 * Reset user preferences back to application defaults.
 *
 * @param {string} [userId] - Unique user identifier
 * @returns {Object} Default preferences
 */
export function resetPreferences(userId) {
  const key = getStorageKey(userId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);

      window.dispatchEvent(
        new CustomEvent('trackflow:preferences-changed', {
          detail: { userId, preferences: { ...DEFAULT_PREFERENCES } },
        })
      );
    }

    return { ...DEFAULT_PREFERENCES };
  } catch (err) {
    console.error('[PreferenceService] Failed to reset preferences:', err);
    throw err;
  }
}
