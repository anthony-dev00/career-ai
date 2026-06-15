"use client";

import * as React from "react";
import { TextInput, Checkbox, Button, IconButton, ProgressBar } from "@instructure/ui";
import { playToggle } from "@/lib/sound";
import { Plus, Trash2, LayoutList, GitCommitHorizontal, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GoalPlanMilestone } from "@thorneai/types/curriculum";
import { createId, daysUntilDate } from "./utils";

interface MilestoneTrackerProps {
  milestones: GoalPlanMilestone[];
  onMilestonesChange: (milestones: GoalPlanMilestone[]) => void;
}

type MilestoneStatus = "completed" | "overdue" | "due-soon" | "upcoming" | "no-date";

function getMilestoneStatus(milestone: GoalPlanMilestone): MilestoneStatus {
  if (milestone.completed) return "completed";
  if (!milestone.dueDate) return "no-date";
  const days = daysUntilDate(milestone.dueDate);
  if (days === null) return "no-date";
  if (days < 0) return "overdue";
  if (days <= 3) return "due-soon";
  return "upcoming";
}

const STATUS_CONFIG: Record<
  MilestoneStatus,
  { label: string; dot: string; badge: string; icon: React.ElementType }
> = {
  completed: {
    label: "Done",
    dot: "bg-emerald-500 ring-emerald-200",
    badge: "bg-emerald-100 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  overdue: {
    label: "Overdue",
    dot: "bg-red-500 ring-red-200",
    badge: "bg-red-100 text-red-700 border-red-200",
    icon: AlertCircle,
  },
  "due-soon": {
    label: "Due soon",
    dot: "bg-amber-500 ring-amber-200",
    badge: "bg-amber-100 text-amber-700 border-amber-200",
    icon: Clock,
  },
  upcoming: {
    label: "On track",
    dot: "bg-primary ring-primary/20",
    badge: "bg-primary/10 text-primary border-primary/20",
    icon: Clock,
  },
  "no-date": {
    label: "No date",
    dot: "bg-muted-foreground/40 ring-muted/50",
    badge: "bg-muted text-muted-foreground border-border",
    icon: Clock,
  },
};

// ─── Timeline View ────────────────────────────────────────────────────────────

interface TimelineViewProps {
  milestones: GoalPlanMilestone[];
  onToggleComplete: (id: string) => void;
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
}

function TimelineView({ milestones, onToggleComplete, expandedId, onExpandedChange }: TimelineViewProps) {
  if (milestones.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <GitCommitHorizontal className="h-8 w-8 text-muted-foreground/40 mb-2" />
        <p className="text-sm text-muted-foreground">No milestones yet.</p>
        <p className="text-xs text-muted-foreground/60 mt-1">Switch to Edit to add some.</p>
      </div>
    );
  }

  const sorted = [...milestones].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  });

  return (
    // The outer div establishes a positioning context so the expanded
    // detail panel can be clamped inside it rather than bleeding off-screen.
    <div className="relative px-2 py-4">
      {/* Horizontal connector line */}
      <div className="absolute left-6 right-6 top-[2.35rem] h-px bg-border" aria-hidden />

      {/* Scrollable node row */}
      <div className="relative flex items-start overflow-x-auto pb-2">
        {sorted.map((milestone) => {
          const status = getMilestoneStatus(milestone);
          const config = STATUS_CONFIG[status];
          const isExpanded = expandedId === milestone.id;
          const formattedDate = milestone.dueDate
            ? new Date(milestone.dueDate + "T00:00:00").toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : null;

          return (
            <div
              key={milestone.id}
              className="flex flex-col items-center flex-1 min-w-[80px] max-w-[140px]"
            >
              {/* Dot */}
              <button
                onClick={() => onExpandedChange(isExpanded ? null : milestone.id)}
                aria-expanded={isExpanded}
                aria-label={`${milestone.title || "Untitled milestone"} — ${config.label}. Click to ${isExpanded ? "collapse" : "expand"}`}
                className={cn(
                  "relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-4 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
                  // Expand the invisible tap area so it meets 44px without changing visual size
                  "before:absolute before:-inset-4 before:content-['']",
                  config.dot,
                  milestone.completed && "opacity-70",
                )}
              />

              {/* Label below dot */}
              <p
                className={cn(
                  "mt-2 max-w-full px-1 text-center text-[11px] font-medium leading-tight text-foreground line-clamp-2",
                  milestone.completed && "line-through text-muted-foreground",
                )}
              >
                {milestone.title || <span className="italic text-muted-foreground">Untitled</span>}
              </p>
              {formattedDate && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">{formattedDate}</p>
              )}

              {/* Expanded detail panel
                  On mobile we avoid `left-1/2 -translate-x-1/2` which overflows small
                  viewports. Instead we pin to the left edge of the scrollable container
                  and let it grow naturally, capping at a safe max-width. */}
              {isExpanded && (
                <div className="absolute left-0 right-0 top-10 z-20 mx-auto mt-2 w-52 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-card p-3 shadow-md sm:left-1/2 sm:right-auto sm:w-52 sm:-translate-x-1/2">
                  <p className="text-xs font-semibold text-foreground mb-1">
                    {milestone.title || "Untitled milestone"}
                  </p>
                  <div className="flex items-center gap-1.5 mb-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                        config.badge,
                      )}
                    >
                      <config.icon className="h-2.5 w-2.5" />
                      {config.label}
                    </span>
                    {formattedDate && (
                      <span className="text-[10px] text-muted-foreground">Due {formattedDate}</span>
                    )}
                  </div>
                  <Button
                    size="small"
                    color={milestone.completed ? "secondary" : "primary"}
                    display="block"
                    onClick={() => {
                      onToggleComplete(milestone.id);
                      onExpandedChange(null);
                    }}
                  >
                    {milestone.completed ? "Mark incomplete" : "Mark complete"}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Edit View ────────────────────────────────────────────────────────────────

interface EditViewProps {
  milestones: GoalPlanMilestone[];
  onMilestonesChange: (milestones: GoalPlanMilestone[]) => void;
}

function EditView({ milestones, onMilestonesChange }: EditViewProps) {
  function addMilestone() {
    onMilestonesChange([
      ...milestones,
      { id: createId(), title: "", dueDate: undefined, completed: false },
    ]);
  }

  function removeMilestone(id: string) {
    onMilestonesChange(milestones.filter((m) => m.id !== id));
  }

  function updateMilestone(id: string, updates: Partial<GoalPlanMilestone>) {
    onMilestonesChange(milestones.map((m) => (m.id === id ? { ...m, ...updates } : m)));
  }

  return (
    <div className="space-y-2">
      {milestones.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-4">
          No milestones yet. Add one below.
        </p>
      )}
      {milestones.map((milestone) => {
        const status = getMilestoneStatus(milestone);
        const config = STATUS_CONFIG[status];
        return (
          <div
            key={milestone.id}
            className={cn(
              "flex flex-col gap-2 rounded-lg border border-border bg-card p-3 transition-opacity sm:flex-row sm:items-center",
              milestone.completed && "opacity-60",
            )}
          >
            {/* Row 1 (mobile): checkbox + title + delete */}
            <div className="flex flex-1 items-center gap-2">
              {/* 44px touch target wrapper for 20px checkbox */}
              <div className="flex h-11 w-11 shrink-0 items-center justify-center">
                <Checkbox
                  label=""
                  checked={milestone.completed}
                  onChange={(e) => {
                    playToggle(e.target.checked);
                    updateMilestone(milestone.id, { completed: e.target.checked });
                  }}
                />
              </div>
              <div className={cn("flex-1", milestone.completed && "line-through")}>
                <TextInput
                  renderLabel=""
                  value={milestone.title}
                  onChange={(_, v) => updateMilestone(milestone.id, { title: v })}
                  placeholder="Milestone title"
                />
              </div>
              <IconButton
                screenReaderLabel={`Remove milestone "${milestone.title}"`}
                withBackground={false}
                withBorder={false}
                onClick={() => removeMilestone(milestone.id)}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </IconButton>
            </div>

            {/* Row 2 (mobile): date + status badge — stacked below title on mobile */}
            <div className="flex items-center gap-2 sm:shrink-0">
              {/* TODO: InstUI — TextInput does not support type="date"; using native input */}
              <input
                type="date"
                value={milestone.dueDate ?? ""}
                onChange={(e) =>
                  updateMilestone(milestone.id, {
                    dueDate: e.target.value || undefined,
                  })
                }
                aria-label={`Due date for "${milestone.title}"`}
                className="h-9 w-full rounded border border-border bg-background px-2 text-sm sm:w-auto"
              />
              <span
                className={cn(
                  "shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  config.badge,
                )}
              >
                {config.label}
              </span>
            </div>
          </div>
        );
      })}
      <Button
        color="secondary"
        size="small"
        onClick={addMilestone}
        margin="x-small 0 0 0"
        renderIcon={<Plus className="h-4 w-4" />}
      >
        Add milestone
      </Button>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function MilestoneTracker({ milestones, onMilestonesChange }: MilestoneTrackerProps) {
  const [view, setView] = React.useState<"timeline" | "edit">("timeline");
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!expandedId) return;
    function handleClick() { setExpandedId(null); }
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [expandedId]);

  const completedCount = milestones.filter((m) => m.completed).length;
  const totalCount = milestones.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  function handleToggleComplete(id: string) {
    onMilestonesChange(
      milestones.map((m) => (m.id === id ? { ...m, completed: !m.completed } : m)),
    );
  }

  return (
    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Milestones</h3>
        <div className="flex items-center gap-3">
          {totalCount > 0 && (
            <span className="text-xs text-muted-foreground">
              {completedCount}/{totalCount} completed
            </span>
          )}
          {/* View toggle — each button is at least 44px tall on mobile */}
          <div className="flex items-center rounded-md border border-border bg-muted/40 p-0.5">
            <button
              onClick={() => setView("timeline")}
              className={cn(
                "flex min-h-[44px] items-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition-colors sm:min-h-0",
                view === "timeline"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={view === "timeline"}
            >
              <GitCommitHorizontal className="h-3 w-3" />
              <span className="hidden sm:inline">Timeline</span>
            </button>
            <button
              onClick={() => setView("edit")}
              className={cn(
                "flex min-h-[44px] items-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition-colors sm:min-h-0",
                view === "edit"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={view === "edit"}
            >
              <LayoutList className="h-3 w-3" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          </div>
        </div>
      </div>

      {/* Progress bar */}
      {totalCount > 0 && (
        <ProgressBar
          screenReaderLabel="Milestone progress"
          valueNow={progressPct}
          valueMax={100}
          size="x-small"
        />
      )}

      {/* View content */}
      {view === "timeline" ? (
        <TimelineView
          milestones={milestones}
          onToggleComplete={handleToggleComplete}
          expandedId={expandedId}
          onExpandedChange={setExpandedId}
        />
      ) : (
        <EditView milestones={milestones} onMilestonesChange={onMilestonesChange} />
      )}
    </div>
  );
}
