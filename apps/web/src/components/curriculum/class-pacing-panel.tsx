"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { CalendarClock, GripVertical, RefreshCw } from "lucide-react";
import { toast } from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type ScheduleWeekRow = {
  weekId: string;
  unitName: string;
  unitOrder: number;
  weekNumber: number;
  title: string;
  dueDate: string | null;
  globalIndex: number;
};

/**
 * Compute the millisecond timestamp to use as a week's due date.
 *
 * If `row.dueDate` is present that date is used. Otherwise the function derives a base time
 * from `classStartsAt` (if provided) or the current time, then offsets it by
 * `(row.globalIndex + 1) * 7` days.
 *
 * @param row - Schedule row; `globalIndex` is used to determine the week offset
 * @param classStartsAt - Optional class start date string (ISO); used as the base when `row.dueDate` is absent
 * @returns The due date as milliseconds since the Unix epoch
 */
function defaultDueMs(
  row: ScheduleWeekRow,
  classStartsAt: string | null,
): number {
  if (row.dueDate) return new Date(row.dueDate).getTime();
  const baseMs = classStartsAt
    ? new Date(classStartsAt).getTime()
    : Date.now();
  const d = new Date(baseMs);
  d.setDate(d.getDate() + (row.globalIndex + 1) * 7);
  return d.getTime();
}

/**
 * Compute millisecond timeline bounds that encompass the provided weeks and class start.
 *
 * If `weeks` is empty, returns a window from 30 days before now to 120 days after now.
 *
 * @param weeks - Array of schedule week rows used to derive due-date points
 * @param classStartsAt - Optional class start date (ISO date string, e.g. "YYYY-MM-DD") used when deriving default due dates for weeks without explicit dueDate
 * @returns An object with `tMin` and `tMax` as millisecond timestamps:
 *  - `tMin` is the earliest week due point minus 7 days (or 30 days before now when `weeks` is empty)
 *  - `tMax` is the latest week due point (or now) plus 21 days (or 120 days after now when `weeks` is empty)
 */
function useTimelineBounds(
  weeks: ScheduleWeekRow[],
  classStartsAt: string | null,
): { tMin: number; tMax: number } {
  return useMemo(() => {
    if (weeks.length === 0) {
      const n = Date.now();
      return { tMin: n - 86400000 * 30, tMax: n + 86400000 * 120 };
    }
    const points = weeks.map((w) => defaultDueMs(w, classStartsAt));
    const tMin = Math.min(...points) - 86400000 * 7;
    const tMax = Math.max(...points, Date.now()) + 86400000 * 21;
    return { tMin, tMax };
  }, [weeks, classStartsAt]);
}

/**
 * Format a millisecond timestamp as a `yyyy-MM-dd` date string.
 *
 * @param ms - Milliseconds since the Unix epoch
 * @returns The date formatted as `yyyy-MM-dd`
 */
function msToYmd(ms: number): string {
  return format(new Date(ms), "yyyy-MM-dd");
}

/**
 * Render a horizontal timeline of draggable week pills for setting due dates.
 *
 * Dragging a pill adjusts its live position and commits the new due date on drag end; clicking a pill without dragging scrolls to that week's row.
 *
 * @param weeks - Array of schedule week rows to display on the timeline
 * @param classStartsAt - Class start date as an ISO string (used to derive default positions) or `null`
 * @param draggingWeekId - Currently active dragged week id, or `null` when none
 * @param setDraggingWeekId - Setter called with the active dragged week id (or `null`)
 * @param onCommitDate - Called when a drag commits a changed day; receives `(weekId, ymd)` where `ymd` is `"yyyy-MM-dd"` or `null` to clear the date
 * @returns The timeline element, or `null` when `weeks` is empty
 */
function PacingDragTimeline({
  weeks,
  classStartsAt,
  draggingWeekId,
  setDraggingWeekId,
  onCommitDate,
}: {
  weeks: ScheduleWeekRow[];
  classStartsAt: string | null;
  draggingWeekId: string | null;
  setDraggingWeekId: (id: string | null) => void;
  onCommitDate: (weekId: string, ymd: string | null) => Promise<void>;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const { tMin, tMax } = useTimelineBounds(weeks, classStartsAt);
  const span = tMax - tMin || 1;

  const dragRef = useRef<{
    weekId: string;
    pointerId: number;
    startClientX: number;
    startMs: number;
    moved: boolean;
    lastMs: number;
  } | null>(null);

  const [liveMsByWeek, setLiveMsByWeek] = useState<Record<string, number>>({});

  useEffect(() => {
    setLiveMsByWeek((prev) => {
      const next = { ...prev };
      for (const w of weeks) {
        if (next[w.weekId] === undefined) {
          next[w.weekId] = defaultDueMs(w, classStartsAt);
        }
      }
      for (const k of Object.keys(next)) {
        if (!weeks.some((w) => w.weekId === k)) delete next[k];
      }
      return next;
    });
  }, [weeks, classStartsAt]);

  const scrollToRow = (weekId: string) => {
    document
      .getElementById(`pacing-week-${weekId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const effectiveMs = (w: ScheduleWeekRow) =>
    liveMsByWeek[w.weekId] ?? defaultDueMs(w, classStartsAt);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const d = dragRef.current;
      const track = trackRef.current;
      if (!d || !track || e.pointerId !== d.pointerId) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const dx = e.clientX - d.startClientX;
      if (Math.abs(dx) > 6) d.moved = true;
      const dMs = (dx / rect.width) * span;
      const next = Math.min(tMax, Math.max(tMin, d.startMs + dMs));
      d.lastMs = next;
      setLiveMsByWeek((prev) => ({ ...prev, [d.weekId]: next }));
    },
    [span, tMax, tMin],
  );

  const endDrag = useCallback(
    async (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      dragRef.current = null;
      setDraggingWeekId(null);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);

      if (!d.moved) {
        scrollToRow(d.weekId);
        return;
      }
      const ms = d.lastMs;
      const row = weeks.find((x) => x.weekId === d.weekId);
      const prevDay = row?.dueDate
        ? msToYmd(new Date(row.dueDate).getTime())
        : null;
      const nextDay = msToYmd(ms);
      if (prevDay === nextDay) return;
      await onCommitDate(d.weekId, nextDay);
    },
    [onPointerMove, onCommitDate, setDraggingWeekId, weeks],
  );

  const onPointerDown = (
    e: React.PointerEvent,
    w: ScheduleWeekRow,
    startMs: number,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      weekId: w.weekId,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startMs,
      moved: false,
      lastMs: startMs,
    };
    setDraggingWeekId(w.weekId);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  };

  if (weeks.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium text-foreground">
          Timeline — drag a week to set its due date (click without dragging jumps to the row)
        </Label>
        <span className="text-[10px] text-muted-foreground hidden sm:inline">
          <GripVertical className="inline size-3 align-text-bottom" /> drag
        </span>
      </div>
      <div
        ref={trackRef}
        className="relative h-14 w-full rounded-lg border border-border bg-muted/40 px-2"
        data-testid="pacing-timeline-track"
      >
        <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-border" />
        {weeks.map((w) => {
          const ms = effectiveMs(w);
          const pct = ((ms - tMin) / span) * 100;
          const active = draggingWeekId === w.weekId;
          return (
            <button
              key={w.weekId}
              type="button"
              title={`${w.unitName} · Week ${w.weekNumber}: ${w.title}`}
              data-testid={`pacing-timeline-pill-${w.weekId}`}
              onPointerDown={(e) => onPointerDown(e, w, ms)}
              style={{ left: `${pct}%` }}
              className={cn(
                "absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2",
                "flex min-w-8 flex-col items-center gap-0.5 rounded-md border bg-background px-1.5 py-1 text-[10px] shadow-sm",
                "cursor-grab active:cursor-grabbing touch-none select-none",
                "border-primary/40 hover:border-primary hover:bg-primary/5",
                active && "ring-2 ring-primary ring-offset-2 scale-105",
              )}
            >
              <GripVertical className="size-3 text-muted-foreground" />
              <span className="font-semibold text-primary tabular-nums">
                W{w.weekNumber}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Render UI for viewing and editing curriculum week due dates using a draggable timeline, a calendar picker, and per-row date inputs with save/clear controls.
 *
 * @param classId - Identifier of the class whose schedule is loaded and modified
 * @param classStartsAt - Optional ISO date string (YYYY-MM-DD or full ISO) used as the default class start date for timeline positioning and auto-fill; may be `null`
 * @returns The React element for the class pacing and due-dates panel
 */
export function ClassPacingPanel({
  classId,
  classStartsAt,
}: {
  classId: string;
  classStartsAt: string | null;
}) {
  const router = useRouter();
  const [weeks, setWeeks] = useState<ScheduleWeekRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoStart, setAutoStart] = useState(() => {
    if (classStartsAt) return classStartsAt.slice(0, 10);
    return new Date().toISOString().slice(0, 10);
  });
  const [autoLoading, setAutoLoading] = useState(false);
  const [editingDue, setEditingDue] = useState<Record<string, string>>({});
  const [calendarWeekId, setCalendarWeekId] = useState<string>("");
  const [draggingWeekId, setDraggingWeekId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/curriculum/classes/${classId}/schedule`);
        const json: {
          data?: { weeks?: ScheduleWeekRow[] };
        } = await res.json();
        if (!cancelled && res.ok && json.data?.weeks) {
          setWeeks(json.data.weeks);
        }
      } catch {
        if (!cancelled) {
          toast.error("Could not load pacing schedule.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  async function patchWeekDue(weekId: string, ymd: string | null) {
    const dueDate =
      ymd === null || ymd === ""
        ? null
        : new Date(`${ymd}T12:00:00`).toISOString();
    const res = await fetch(
      `/api/curriculum/classes/${classId}/weeks/${weekId}/schedule`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate }),
      },
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error((body as { error?: string }).error ?? "Could not save due date.");
      return;
    }
    const iso = (body as { data?: { dueDate?: string | null } }).data?.dueDate ?? null;
    setWeeks((prev) =>
      prev.map((w) => (w.weekId === weekId ? { ...w, dueDate: iso } : w)),
    );
    toast.success(ymd ? "Due date saved." : "Due date cleared.");
    router.refresh();
  }

  async function runAutoFill() {
    setAutoLoading(true);
    try {
      const res = await fetch(`/api/curriculum/classes/${classId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: new Date(`${autoStart}T12:00:00`).toISOString(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error((json as { error?: string }).error ?? "Auto-fill failed.");
        return;
      }
      const next = (json as { data?: { weeks?: ScheduleWeekRow[] } }).data?.weeks;
      if (next) setWeeks(next);
      toast.success("Due dates auto-filled.");
      router.refresh();
    } catch {
      toast.error("Network error while auto-filling.");
    } finally {
      setAutoLoading(false);
    }
  }

  const dueDays = useMemo(() => {
    const set = new Set<string>();
    for (const w of weeks) {
      if (w.dueDate) {
        set.add(format(new Date(w.dueDate), "yyyy-MM-dd"));
      }
    }
    return set;
  }, [weeks]);

  return (
    <Card data-testid="class-pacing-panel">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarClock className="size-4 text-muted-foreground" />
          Pacing & due dates
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Set deadlines per curriculum week. Use the <strong>timeline</strong> (drag), the{" "}
          <strong>calendar</strong> (pick a week then a date), or edit rows below. Students see due
          and overdue badges on class pages.
        </p>
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <label htmlFor="pacing-auto-start" className="text-xs font-medium text-foreground">
              Auto-fill start date
            </label>
            <Input
              id="pacing-auto-start"
              type="date"
              value={autoStart}
              onChange={(e) => setAutoStart(e.target.value)}
              className="max-w-xs"
              data-testid="pacing-auto-start-date"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={autoLoading || loading}
            onClick={() => void runAutoFill()}
            data-testid="pacing-auto-fill-btn"
          >
            {autoLoading ? (
              <RefreshCw className="mr-2 size-4 animate-spin" />
            ) : null}
            Auto-fill dates
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading schedule…</p>
        ) : weeks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No weeks in this curriculum.</p>
        ) : (
          <>
            <PacingDragTimeline
              weeks={weeks}
              classStartsAt={classStartsAt}
              draggingWeekId={draggingWeekId}
              setDraggingWeekId={setDraggingWeekId}
              onCommitDate={async (weekId, ymd) => {
                await patchWeekDue(weekId, ymd);
              }}
            />

            <div className="space-y-2 rounded-lg border border-border bg-muted/15 p-3">
              <Label className="text-xs font-medium text-foreground">
                Calendar — choose a week, then click a day to set its due date
              </Label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <Select value={calendarWeekId || undefined} onValueChange={setCalendarWeekId}>
                  <SelectTrigger
                    className="w-full sm:w-[280px]"
                    data-testid="pacing-calendar-week-select"
                  >
                    <SelectValue placeholder="Select a week…" />
                  </SelectTrigger>
                  <SelectContent>
                    {weeks.map((w) => (
                      <SelectItem key={w.weekId} value={w.weekId}>
                        {w.unitName} · W{w.weekNumber}: {w.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div
                  className="rounded-md border border-border bg-background p-1"
                  data-testid="pacing-calendar"
                >
                  <Calendar
                    mode="single"
                    onSelect={(d) => {
                      if (!d || !calendarWeekId) {
                        if (!calendarWeekId) {
                          toast.error("Select a week first.");
                        }
                        return;
                      }
                      void patchWeekDue(calendarWeekId, format(d, "yyyy-MM-dd"));
                    }}
                    modifiers={{
                      hasDue: (date) => dueDays.has(format(date, "yyyy-MM-dd")),
                    }}
                    modifiersClassNames={{
                      hasDue:
                        "bg-primary/15 font-semibold text-foreground border border-primary/25",
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              <div className="max-h-[420px] overflow-y-auto divide-y divide-border">
                {weeks.map((row) => (
                  <div
                    key={row.weekId}
                    id={`pacing-week-${row.weekId}`}
                    className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between bg-white scroll-mt-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {row.unitName} · Week {row.weekNumber}
                      </p>
                      <p className="text-sm font-medium text-foreground truncate">{row.title}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Input
                        type="date"
                        className="w-[150px]"
                        data-testid={`pacing-row-date-${row.weekId}`}
                        value={
                          editingDue[row.weekId] ??
                          (row.dueDate ? row.dueDate.slice(0, 10) : "")
                        }
                        onChange={(e) =>
                          setEditingDue((prev) => ({
                            ...prev,
                            [row.weekId]: e.target.value,
                          }))
                        }
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const ymd =
                            editingDue[row.weekId] ??
                            (row.dueDate ? row.dueDate.slice(0, 10) : "");
                          void patchWeekDue(row.weekId, ymd || null);
                        }}
                      >
                        Save
                      </Button>
                      {row.dueDate ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => {
                            setEditingDue((prev) => ({ ...prev, [row.weekId]: "" }));
                            void patchWeekDue(row.weekId, null);
                          }}
                        >
                          Clear
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
