"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
 * Extracts a non-empty `href` value from a metadata object if present.
 *
 * @param metadata - Arbitrary metadata that may contain an `href` property
 * @returns The `href` string when `metadata.href` is a non-empty string, `null` otherwise
 */
function hrefFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const h = (metadata as Record<string, unknown>).href;
  return typeof h === "string" && h.length > 0 ? h : null;
}

/**
 * Render an icon representing a notification type.
 *
 * @param type - Notification type identifier. Expected values include:
 *   "ANNOUNCEMENT", "QUIZ_SCORED", "TEST_SCORED", "LESSON_COMPLETED",
 *   "DUE_DATE_APPROACHING", "OVERDUE", "STUDENT_ENROLLED", "MEMBER_INVITED".
 * @returns A React element for the corresponding icon; falls back to a bell icon for unknown types.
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
 * Client-side component that renders and manages a paginated notifications list.
 *
 * Renders notification rows fetched from /api/notifications and provides:
 * - initial load and incremental "Load more" pagination (pageSize=20) with de-duplication when appending,
 * - per-item click behavior that marks unread notifications as read (PATCH /api/notifications/{id}/read) and navigates if the notification metadata contains a href,
 * - a "Mark all read" action that posts to /api/notifications/read-all and refreshes the first page,
 * - loading, loading-more, and empty states, and relative timestamps for each notification.
 *
 * @returns A React element displaying the notifications list with pagination, load states, and actions.
 *
 * @public
 */
export function NotificationsPageClient() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (p: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const res = await fetch(
        `/api/notifications?page=${p}&pageSize=20&sync=${p === 1 ? "1" : "0"}`,
      );
      if (!res.ok) {
        if (!append) setItems([]);
        return;
      }
      const json = (await res.json()) as {
        data: NotificationRow[];
        pagination: { totalPages: number };
      };
      setTotalPages(json.pagination?.totalPages ?? 1);
      if (append) {
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const next = [...prev];
          for (const row of json.data ?? []) {
            if (!seen.has(row.id)) {
              seen.add(row.id);
              next.push(row);
            }
          }
          return next;
        });
      } else {
        setItems(json.data ?? []);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    void load(1, false);
    setPage(1);
  }, [load]);

  async function onRowClick(row: NotificationRow) {
    if (!row.isRead) {
      await fetch(`/api/notifications/${row.id}/read`, { method: "PATCH" });
    }
    const href = hrefFromMetadata(row.metadata);
    if (href) router.push(href);
  }

  async function markAllRead() {
    await fetch("/api/notifications/read-all", { method: "POST" });
    void load(1, false);
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            Updates from your classes and organization.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard">Back</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void markAllRead()}
          >
            Mark all read
          </Button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Loading…
        </p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-border py-16 text-center">
          <Bell className="mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            You&apos;re all caught up
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            New alerts will show up here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={cn(
                  "flex w-full gap-3 rounded-lg border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-muted/40",
                  !row.isRead && "ring-1 ring-primary/20",
                )}
                onClick={() => void onRowClick(row)}
              >
                <TypeIcon type={row.type} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{row.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {row.message}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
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

      {page < totalPages ? (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            disabled={loadingMore}
            onClick={() => {
              const next = page + 1;
              setPage(next);
              void load(next, true);
            }}
          >
            {loadingMore ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
