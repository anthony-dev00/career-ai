"use client";

import { useEffect, useState } from "react";
import { playNotification } from "@/lib/sound";

export type NotificationStreamEvent = {
  id: string;
  notificationType: string;
  title: string;
  message: string;
  metadata: unknown;
  isRead: boolean;
  createdAt: string;
};

/**
 * Subscribes to the server notifications stream and exposes notification state.
 *
 * The hook opens an EventSource to "/api/notifications/stream", updates `unreadCount`
 * when a "connected" or "notification" event is received, and stores the most recent
 * notification as `latestNotification`. The EventSource is closed when the component unmounts.
 *
 * @returns An object containing:
 * - `unreadCount` — the current number of unread notifications.
 * - `setUnreadCount` — state setter for `unreadCount`.
 * - `latestNotification` — the most recent `NotificationStreamEvent` received, or `null` if none.
 */
export function useNotificationStream() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotification, setLatestNotification] =
    useState<NotificationStreamEvent | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/notifications/stream");

    es.addEventListener("connected", (e: MessageEvent<string>) => {
      const data = JSON.parse(e.data) as { unreadCount: number };
      setUnreadCount(data.unreadCount);
    });

    es.addEventListener("notification", (e: MessageEvent<string>) => {
      const data = JSON.parse(e.data) as NotificationStreamEvent;
      setLatestNotification(data);
      setUnreadCount((c) => c + 1);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        playNotification();
      }
    });

    return () => es.close();
  }, []);

  return { unreadCount, setUnreadCount, latestNotification };
}
