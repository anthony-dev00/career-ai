"use client";

import { useCallback, useEffect, useState } from "react";
import { useNotificationStream } from "@/hooks/useNotificationStream";
import { useRouter } from "next/navigation";
import {
  Bell,
  Megaphone,
  CheckCircle2,
  ClipboardCheck,
  BookOpenCheck,
  CalendarClock,
  AlertTriangle,
  UserPlus,
  Mail,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  message: string;
  metadata: unknown;
  isRead: boolean;
  createdAt: string;
};

/**
 * Extracts the `href` field from a metadata object when it is a non-empty string.
 *
 * @param metadata - Arbitrary value expected to be a non-array object containing an `href` property.
 * @returns The `href` string when present and has length > 0, `null` otherwise.
 */
function hrefFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const h = (metadata as Record<string, unknown>).href;
  return typeof h === "string" && h.length > 0 ? h : null;
}

/**
 * Selects and renders a small icon that represents the given notification type.
 *
 * @param type - Notification kind; expected values include `"ANNOUNCEMENT"`, `"QUIZ_SCORED"`, `"TEST_SCORED"`, `"LESSON_COMPLETED"`, `"DUE_DATE_APPROACHING"`, `"OVERDUE"`, `"STUDENT_ENROLLED"`, and `"MEMBER_INVITED"`. Unknown values render a bell icon.
 * @returns A JSX element for the icon corresponding to `type`.
 */
function TypeIcon({ type }: { type: string }) {
  const cls = "h-4 w-4 shrink-0 text-muted-foreground";
  switch (type) {
    case "ANNOUNCEMENT":
      return <Megaphone className={cls} />;
    case "QUIZ_SCORED":
      return <CheckCircle2 className={cls} />;
    case "TEST_SCORED":
      return <ClipboardCheck className={cls} />;
    case "LESSON_COMPLETED":
      return <BookOpenCheck className={cls} />;
    case "DUE_DATE_APPROACHING":
      return <CalendarClock className={cls} />;
    case "OVERDUE":
      return <AlertTriangle className={cls} />;
    case "STUDENT_ENROLLED":
      return <UserPlus className={cls} />;
    case "MEMBER_INVITED":
      return <Mail className={cls} />;
    default:
      return <Bell className={cls} />;
  }
}

/**
 * Render a notification bell with an unread badge and a dropdown listing recent notifications.
 *
 * The dropdown provides "Mark all read" and "View all" actions. Clicking a notification will mark it read (if unread), close the dropdown, and navigate to a target URL derived from the notification metadata or to the notifications page when no target exists. The unread badge reflects the current unread count (capped at "99+") and is seeded on mount and kept in sync with a notification stream; opening the dropdown loads recent notifications and it reloads while open when new notifications arrive.
 *
 * @returns The notification bell React element with its unread badge and dropdown content
 */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { unreadCount, setUnreadCount, latestNotification } = useNotificationStream();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?page=1&pageSize=10");
      if (!res.ok) {
        setItems([]);
        return;
      }
      const json = (await res.json()) as { data: NotificationRow[] };
      setItems(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  // Seed the initial count and run the scheduled sync on mount.
  // The SSE `connected` event will overwrite this once the stream opens.
  useEffect(() => {
    void fetch("/api/notifications/unread-count?sync=1")
      .then((r) => r.json())
      .then((j: { data?: { count: number } }) =>
        setUnreadCount(j.data?.count ?? 0),
      );
  }, [setUnreadCount]);

  // Refresh the dropdown list when a new notification arrives while it is open.
  useEffect(() => {
    if (latestNotification && open) void loadRecent();
  }, [latestNotification, open, loadRecent]);

  useEffect(() => {
    if (open) void loadRecent();
  }, [open, loadRecent]);

  /**
   * Marks all notifications as read, clears the unread badge, and refreshes the recent list.
   *
   * Calls the server endpoint to mark all notifications read, sets the in-memory unread count to 0, and reloads the recent notifications shown in the dropdown.
   */
  async function markAllRead() {
    await fetch("/api/notifications/read-all", { method: "POST" });
    setUnreadCount(0);
    await loadRecent();
  }

  /**
   * Handle a notification row click: mark the notification read if needed, close the dropdown, and navigate to the notification target or the notifications list.
   *
   * Marks the notification as read via the API when `row.isRead` is false and decrements the unread count (never below zero). Determines a navigation target from `row.metadata`; if a target exists navigates there, otherwise navigates to `/notifications`. Always closes the dropdown before navigating.
   *
   * @param row - The clicked notification row; used to mark read and to derive the navigation target from its `metadata`
   */
  async function onRowClick(row: NotificationRow) {
    if (!row.isRead) {
      await fetch(`/api/notifications/${row.id}/read`, { method: "PATCH" });
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    const href = hrefFromMetadata(row.metadata);
    setOpen(false);
    if (href) router.push(href);
    else router.push("/notifications");
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 shrink-0"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <span className="text-sm font-medium">Notifications</span>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void markAllRead()}
            >
              Mark all read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setOpen(false);
                router.push("/notifications");
              }}
            >
              View all
            </Button>
          </div>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {loading ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Loading…
            </p>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              No notifications yet.
            </p>
          ) : (
            <ul>
              {items.map((row) => (
                <li key={row.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    className={cn(
                      "flex w-full gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/60",
                      !row.isRead && "bg-primary/5",
                    )}
                    onClick={() => void onRowClick(row)}
                  >
                    <TypeIcon type={row.type} />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate font-medium",
                          !row.isRead && "text-foreground",
                        )}
                      >
                        {row.title}
                      </p>
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {row.message}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatDistanceToNow(new Date(row.createdAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
