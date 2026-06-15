"use client";

import type { ActivityDay } from "@/lib/dashboard/new-dashboard-types";

interface ActivityHeatmapProps {
  activityByDay: ActivityDay[];
}

const DAY_COLS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEKS = 5;

function intensityClass(count: number): string {
  if (count === 0) return "bg-slate-100";
  if (count === 1) return "bg-indigo-200";
  if (count <= 3) return "bg-indigo-400";
  return "bg-indigo-600";
}

export function ActivityHeatmap({ activityByDay }: ActivityHeatmapProps) {
  // Build count map
  const countMap = new Map<string, number>();
  for (const d of activityByDay) {
    countMap.set(d.date, d.count);
  }

  // Find the Monday that starts our first week (WEEKS weeks ago)
  const today = new Date();
  const todayDow = today.getDay(); // 0=Sun
  const daysToMonday = todayDow === 0 ? 6 : todayDow - 1;
  // Monday of current week
  const thisMonday = new Date(today);
  thisMonday.setDate(today.getDate() - daysToMonday);
  thisMonday.setHours(0, 0, 0, 0);
  // Start = (WEEKS-1) weeks before this Monday
  const startMonday = new Date(thisMonday);
  startMonday.setDate(thisMonday.getDate() - (WEEKS - 1) * 7);

  // Build rows: each row is one week (Mon→Sun), with week label
  const rows: Array<{
    weekLabel: string;
    days: Array<{ date: string; count: number; label: string }>;
  }> = [];

  for (let w = 0; w < WEEKS; w++) {
    const monday = new Date(startMonday);
    monday.setDate(startMonday.getDate() + w * 7);
    const weekLabel = monday.toLocaleDateString("en", {
      month: "short",
      day: "numeric",
    });

    const days = Array.from({ length: 7 }, (_, d) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + d);
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      return {
        date: key,
        count: countMap.get(key) ?? 0,
        label: day.toLocaleDateString("en", { month: "short", day: "numeric" }),
      };
    });

    rows.push({ weekLabel, days });
  }

  // Audit fix: the "Consistency is key!" cheer reads as auto-encouragement
  // when the heatmap is empty. Only show it once there's a session to praise.
  const hasAnyActivity = rows.some((r) => r.days.some((d) => d.count > 0));

  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">Activity Heatmap</p>
        {hasAnyActivity ? (
          <p className="text-xs text-slate-400">Consistency is key! Keep it up.</p>
        ) : (
          <p className="text-xs text-slate-400">Your sessions will appear here.</p>
        )}
      </div>

      {/* Day-of-week column headers */}
      <div className="mb-1 flex items-center">
        {/* Spacer for week-label column */}
        <div className="w-14 shrink-0" />
        <div className="grid flex-1 grid-cols-7 gap-1.5">
          {DAY_COLS.map((d, i) => (
            <span key={i} className="text-center text-[10px] font-medium text-slate-400">
              {d}
            </span>
          ))}
        </div>
      </div>

      {/* Rows: one per week */}
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.weekLabel} className="flex items-center gap-0">
            {/* Week label */}
            <span className="w-14 shrink-0 text-[10px] text-slate-400">
              {row.weekLabel}
            </span>
            {/* Day cells */}
            <div className="grid flex-1 grid-cols-7 gap-1.5">
              {row.days.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.label}: ${cell.count} session${cell.count !== 1 ? "s" : ""}`}
                  className={`h-4 w-full rounded-sm ${intensityClass(cell.count)} cursor-default`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-400">
        <span>Less</span>
        {[0, 1, 2, 4].map((n, i) => (
          <div key={i} className={`h-3 w-3 rounded-sm ${intensityClass(n)}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
