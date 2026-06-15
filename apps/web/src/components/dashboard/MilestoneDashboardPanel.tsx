"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  GitCommitHorizontal,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AggregateMilestone } from "@/app/api/curriculum/milestones/route";

interface MilestoneDashboardPanelProps {
  milestones: AggregateMilestone[];
}

type MilestoneStatus = "completed" | "overdue" | "due-soon" | "upcoming" | "no-date";

function daysUntil(dateStr: string): number | null {
  const due = new Date(dateStr + "T00:00:00");
  if (isNaN(due.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getStatus(m: AggregateMilestone): MilestoneStatus {
  if (m.completed) return "completed";
  if (!m.dueDate) return "no-date";
  const days = daysUntil(m.dueDate);
  if (days === null) return "no-date";
  if (days < 0) return "overdue";
  if (days <= 3) return "due-soon";
  return "upcoming";
}

const STATUS_CONFIG: Record<
  MilestoneStatus,
  {
    dot: string;
    rowBg: string;
    badge: string;
    icon: React.ElementType;
    label: string;
  }
> = {
  completed: {
    dot: "bg-emerald-500",
    rowBg: "opacity-60",
    badge: "bg-emerald-100 text-emerald-700",
    icon: CheckCircle2,
    label: "Done",
  },
  overdue: {
    dot: "bg-red-500",
    rowBg: "",
    badge: "bg-red-100 text-red-700",
    icon: AlertCircle,
    label: "Overdue",
  },
  "due-soon": {
    dot: "bg-amber-500",
    rowBg: "",
    badge: "bg-amber-100 text-amber-700",
    icon: Clock,
    label: "Due soon",
  },
  upcoming: {
    dot: "bg-primary",
    rowBg: "",
    badge: "bg-primary/10 text-primary",
    icon: Clock,
    label: "Upcoming",
  },
  "no-date": {
    dot: "bg-muted-foreground/40",
    rowBg: "",
    badge: "bg-muted text-muted-foreground",
    icon: Clock,
    label: "No date",
  },
};

// ─── Horizontal mini-timeline (top of panel) ──────────────────────────────────

function MiniTimeline({ milestones }: { milestones: AggregateMilestone[] }) {
  const activeMilestones = milestones.filter((m) => !m.completed).slice(0, 8);
  if (activeMilestones.length === 0) return null;

  return (
    <div className="relative mb-4">
      <div className="absolute left-0 right-0 top-[9px] h-px bg-border" aria-hidden />
      <div className="relative flex items-start gap-0 overflow-x-auto">
        {activeMilestones.map((m) => {
          const status = getStatus(m);
          const config = STATUS_CONFIG[status];
          const formattedDate = m.dueDate
            ? new Date(m.dueDate + "T00:00:00").toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : null;

          return (
            <div key={m.id} className="flex flex-col items-center flex-1 min-w-[60px] max-w-[100px]">
              <div
                className={cn(
                  "relative z-10 h-[18px] w-[18px] rounded-full ring-4 ring-background",
                  config.dot,
                )}
                title={m.title}
              />
              <p className="mt-1.5 max-w-full px-0.5 text-center text-[10px] text-foreground font-medium line-clamp-2 leading-tight">
                {m.title || "Untitled"}
              </p>
              {formattedDate && (
                <p className="text-[9px] text-muted-foreground mt-0.5">{formattedDate}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Panel ───────────────────────────────────────────────────────────────

export function MilestoneDashboardPanel({ milestones: rawMilestones }: MilestoneDashboardPanelProps) {
  // Deduplicate by ID — the API may return the same milestone from multiple plan joins
  const milestones = React.useMemo(() => {
    const seen = new Set<string>();
    return rawMilestones.filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [rawMilestones]);

  const completedCount = milestones.filter((m) => m.completed).length;
  const totalCount = milestones.length;
  const overdueCount = milestones.filter((m) => getStatus(m) === "overdue").length;

  if (totalCount === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center">
        <GitCommitHorizontal className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
        <p className="text-sm text-muted-foreground">No milestones yet.</p>
        <p className="text-xs text-muted-foreground/60 mt-1">
          Create a goal plan in any lesson to start tracking milestones here.
        </p>
      </div>
    );
  }

  // Show the 5 most urgent non-completed milestones in the list
  const listItems = milestones.filter((m) => !m.completed).slice(0, 5);
  const recentlyCompleted = milestones.filter((m) => m.completed).slice(0, 2);
  const displayItems = [...listItems, ...recentlyCompleted];

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div className="flex items-center gap-2">
          <GitCommitHorizontal className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">Milestones</h2>
        </div>
        <div className="flex items-center gap-2">
          {overdueCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-3 w-3" />
              {overdueCount} overdue
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {completedCount}/{totalCount} done
          </span>
        </div>
      </div>

      <div className="p-5">
        {/* Mini timeline */}
        <MiniTimeline milestones={milestones} />

        {/* Progress bar */}
        <div className="mb-4">
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${Math.round((completedCount / totalCount) * 100)}%` }}
            />
          </div>
        </div>

        {/* Milestone rows */}
        <div className="space-y-1.5">
          {displayItems.map((m) => {
            const status = getStatus(m);
            const config = STATUS_CONFIG[status];
            const Icon = config.icon;
            const formattedDate = m.dueDate
              ? new Date(m.dueDate + "T00:00:00").toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })
              : null;

            return (
              <div
                key={m.id}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 bg-muted/30 border border-border/50",
                  config.rowBg,
                )}
              >
                <div className={cn("h-2 w-2 shrink-0 rounded-full", config.dot)} />
                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      "text-sm font-medium text-foreground truncate",
                      m.completed && "line-through text-muted-foreground",
                    )}
                  >
                    {m.title || "Untitled milestone"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{m.planTitle}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {formattedDate && (
                    <span className="text-xs text-muted-foreground">{formattedDate}</span>
                  )}
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                      config.badge,
                    )}
                  >
                    <Icon className="h-2.5 w-2.5" />
                    {config.label}
                  </span>
                  <Link
                    href={`/curriculum/classes/${m.classId}/lessons/${m.lessonId}`}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={`Go to lesson for "${m.title}"`}
                  >
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {totalCount > listItems.length + recentlyCompleted.length && (
          <p className="mt-3 text-xs text-muted-foreground text-center">
            +{totalCount - displayItems.length} more milestones across your plans
          </p>
        )}
      </div>
    </div>
  );
}
