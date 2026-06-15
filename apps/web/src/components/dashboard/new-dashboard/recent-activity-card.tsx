"use client";

import Link from "next/link";
import { Check, Clock, AlertCircle, ArrowRight } from "lucide-react";

import type { ActivityItem } from "@/lib/dashboard/new-dashboard-types";
import { formatActivityTimestamp } from "@/lib/dashboard/new-dashboard-helpers";
import { wizardTokens } from "@/components/wizard/tokens";

interface RecentActivityCardProps {
  activities: ActivityItem[];
}

type RowVariant = "success" | "info" | "warning";

interface RowConfig {
  variant: RowVariant;
  Icon: typeof Check;
  label: string;
  showProgress: boolean;
}

function getRowConfig(status?: string): RowConfig {
  const s = status?.toLowerCase();
  if (s === "completed" || s === "done") {
    return { variant: "success", Icon: Check, label: "Completed", showProgress: false };
  }
  if (s === "running" || s === "in progress") {
    return { variant: "info", Icon: Clock, label: "In Progress", showProgress: true };
  }
  return { variant: "warning", Icon: AlertCircle, label: "Pending", showProgress: false };
}

const ICON_BG: Record<RowVariant, string> = {
  success: "bg-emerald-100 text-emerald-700",
  info: "bg-blue-100 text-blue-700",
  warning: "bg-amber-100 text-amber-700",
};

const BORDER_LEFT: Record<RowVariant, string> = {
  success: "border-l-emerald-500",
  info: "border-l-blue-600",
  warning: "border-l-amber-500",
};

const BADGE: Record<RowVariant, string> = {
  success: "bg-emerald-50 text-emerald-700",
  info: "bg-blue-50 text-blue-700",
  warning: "bg-amber-50 text-amber-700",
};

export function RecentActivityCard({ activities }: RecentActivityCardProps) {
  const display = activities.slice(0, 4);

  return (
    <section
      aria-label="Recent activity"
      className={`flex flex-col ${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} px-5 py-4`}
    >
      <header className="flex items-center justify-between gap-3">
        <h3 className={`text-[14px] font-bold ${wizardTokens.textPrimary}`}>
          Recent activity
        </h3>
        <span className={`text-[11px] ${wizardTokens.textSecondary}`}>
          Last 7 days
        </span>
      </header>

      {display.length === 0 ? (
        <div
          className={`mt-4 rounded-lg border border-dashed border-neutral-200 py-8 text-center text-[13px] ${wizardTokens.textSecondary}`}
        >
          No activity yet — start your first session.
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {display.map((activity) => {
            const cfg = getRowConfig(activity.status);
            const Icon = cfg.Icon;
            const pct =
              typeof activity.progressPct === "number" &&
              Number.isFinite(activity.progressPct)
                ? Math.max(0, Math.min(100, activity.progressPct))
                : null;
            return (
              <li
                key={activity.id}
                className={`flex items-center gap-3 rounded-lg border border-neutral-200 ${BORDER_LEFT[cfg.variant]} border-l-[3px] bg-white px-3 py-2.5 transition-shadow hover:shadow-[0_3px_12px_-4px_rgba(15,23,42,0.10)]`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${ICON_BG[cfg.variant]}`}
                  aria-hidden="true"
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[13px] font-bold ${wizardTokens.textPrimary}`}
                  >
                    {activity.title}
                  </p>
                  <div
                    className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${wizardTokens.textSecondary}`}
                  >
                    <span
                      className={`rounded-full px-1.5 py-px text-[10px] font-bold uppercase tracking-[0.04em] ${BADGE[cfg.variant]}`}
                    >
                      {cfg.label}
                    </span>
                    {cfg.showProgress && pct !== null && (
                      <>
                        <span className="h-1 w-1 rounded-full bg-neutral-300" />
                        <span>{pct}%</span>
                      </>
                    )}
                  </div>
                </div>
                <time
                  dateTime={activity.timestamp}
                  className={`shrink-0 whitespace-nowrap text-[11px] ${wizardTokens.textHint}`}
                >
                  {formatActivityTimestamp(activity.timestamp) || "—"}
                </time>
              </li>
            );
          })}
        </ul>
      )}

      {activities.length > 0 && (
        <div className="mt-3 border-t border-neutral-200 pt-3">
          <Link
            href="/dashboard"
            className={`inline-flex items-center gap-1 text-[12px] font-bold ${wizardTokens.blueAccent} hover:underline`}
          >
            View all activity
            <ArrowRight className="h-3 w-3" strokeWidth={2.5} />
          </Link>
        </div>
      )}
    </section>
  );
}
