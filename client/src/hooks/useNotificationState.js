import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './useAuth';
import {
  getReadNotificationIds,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  clearReadNotifications,
} from '../services/notificationService';

/**
 * Custom React hook managing read/unread state for activity notifications.
 * Automatically ties read status to the authenticated user and keeps state synchronized.
 */
export function useNotificationState() {
  const { user } = useAuth();
  const userId = user?.id || user?.email || 'anonymous';

  const [readIds, setReadIds] = useState(() => getReadNotificationIds(userId));

  // Re-synchronize when authenticated user changes
  useEffect(() => {
    setReadIds(getReadNotificationIds(userId));
  }, [userId]);

  // Synchronize across window events and storage events
  useEffect(() => {
    function handleReadChanged(e) {
      if (!e.detail?.userId || e.detail.userId === userId) {
        setReadIds(e.detail?.readIds || getReadNotificationIds(userId));
      }
    }

    function handleStorageChanged(e) {
      if (e.key && e.key.startsWith('trackflow_read_notifs_')) {
        setReadIds(getReadNotificationIds(userId));
      }
    }

    window.addEventListener('trackflow:notifications-read-changed', handleReadChanged);
    window.addEventListener('storage', handleStorageChanged);

    return () => {
      window.removeEventListener('trackflow:notifications-read-changed', handleReadChanged);
      window.removeEventListener('storage', handleStorageChanged);
    };
  }, [userId]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const isRead = useCallback(
    (id) => {
      if (!id) return false;
      return readSet.has(id);
    },
    [readSet]
  );

  const markAsRead = useCallback(
    (id) => {
      const updated = markNotificationAsRead(userId, id);
      setReadIds(updated);
      return updated;
    },
    [userId]
  );

  const markAllAsRead = useCallback(
    (ids) => {
      const updated = markAllNotificationsAsRead(userId, ids);
      setReadIds(updated);
      return updated;
    },
    [userId]
  );

  const resetReadState = useCallback(() => {
    clearReadNotifications(userId);
    setReadIds([]);
  }, [userId]);

  return {
    readIds,
    isRead,
    markAsRead,
    markAllAsRead,
    resetReadState,
  };
}

export default useNotificationState;
