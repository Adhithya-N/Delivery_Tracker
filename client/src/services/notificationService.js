/**
 * Notification Service.
 * Manages user-scoped read/unread status for activity notifications in persistent storage.
 * Maintains complete account isolation, corrupt storage recovery, and app-wide sync events.
 */

const STORAGE_PREFIX = 'trackflow_read_notifs_';
const MAX_STORED_READ_IDS = 500;

/**
 * Generate a safe, user-scoped storage key.
 * Keeps notification read states isolated between authenticated accounts.
 *
 * @param {string} [userId] - Unique user identifier (CUID or email handle)
 * @returns {string} Scoped localStorage key
 */
export function getStorageKey(userId) {
  const safeId =
    userId && typeof userId === 'string' && userId.trim()
      ? userId.trim().toLowerCase().replace(/[^a-z0-9_@-]/g, '_')
      : 'anonymous';
  return `${STORAGE_PREFIX}${safeId}`;
}

/**
 * Retrieve persisted read notification IDs for a given user.
 * Recovers gracefully from corrupted, missing, or malformed stored values.
 *
 * @param {string} [userId] - Unique user identifier
 * @returns {string[]} Array of activity/notification IDs marked as read
 */
export function getReadNotificationIds(userId) {
  const key = getStorageKey(userId);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }

    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    // Filter to valid string IDs
    return parsed.filter((id) => typeof id === 'string' && id.trim().length > 0);
  } catch (err) {
    console.warn('[NotificationService] Stored read notifications corrupted; resetting to empty:', err);
    return [];
  }
}

/**
 * Mark a single notification ID as read for a given user.
 *
 * @param {string} [userId] - Unique user identifier
 * @param {string} notificationId - Activity ID to mark as read
 * @returns {string[]} Updated array of read notification IDs
 */
export function markNotificationAsRead(userId, notificationId) {
  if (!notificationId || typeof notificationId !== 'string') {
    return getReadNotificationIds(userId);
  }

  const key = getStorageKey(userId);
  try {
    const current = getReadNotificationIds(userId);
    if (current.includes(notificationId)) {
      return current;
    }

    // Prepend new ID and enforce maximum history limit
    const updated = [notificationId, ...current].slice(0, MAX_STORED_READ_IDS);

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(updated));

      window.dispatchEvent(
        new CustomEvent('trackflow:notifications-read-changed', {
          detail: { userId, readIds: updated },
        })
      );
    }

    return updated;
  } catch (err) {
    console.error('[NotificationService] Failed to mark notification as read:', err);
    return getReadNotificationIds(userId);
  }
}

/**
 * Mark multiple notification IDs as read at once for a given user.
 *
 * @param {string} [userId] - Unique user identifier
 * @param {string[]} notificationIds - Array of activity IDs to mark as read
 * @returns {string[]} Updated array of read notification IDs
 */
export function markAllNotificationsAsRead(userId, notificationIds = []) {
  if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
    return getReadNotificationIds(userId);
  }

  const key = getStorageKey(userId);
  try {
    const current = getReadNotificationIds(userId);
    const idSet = new Set(current);

    notificationIds.forEach((id) => {
      if (typeof id === 'string' && id.trim().length > 0) {
        idSet.add(id);
      }
    });

    const updated = Array.from(idSet).slice(0, MAX_STORED_READ_IDS);

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(updated));

      window.dispatchEvent(
        new CustomEvent('trackflow:notifications-read-changed', {
          detail: { userId, readIds: updated },
        })
      );
    }

    return updated;
  } catch (err) {
    console.error('[NotificationService] Failed to mark all notifications as read:', err);
    return getReadNotificationIds(userId);
  }
}

/**
 * Clear stored read notification history for a user (e.g. testing or user reset).
 *
 * @param {string} [userId] - Unique user identifier
 */
export function clearReadNotifications(userId) {
  const key = getStorageKey(userId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);

      window.dispatchEvent(
        new CustomEvent('trackflow:notifications-read-changed', {
          detail: { userId, readIds: [] },
        })
      );
    }
  } catch (err) {
    console.error('[NotificationService] Failed to clear read notifications:', err);
  }
}
