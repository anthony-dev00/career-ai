"use client";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { GoalPlanMilestone } from "@thorneai/types/curriculum";
import { milestoneReadOnlyStatus } from "../utils";

interface ReadOnlyMilestonesProps {
  milestones: GoalPlanMilestone[];
}

export function ReadOnlyMilestones({ milestones }: ReadOnlyMilestonesProps) {
  const completedCount = milestones.filter((m) => m.completed).length;
  const totalCount = milestones.length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-foreground">Milestones</h4>
        <span className="text-xs text-muted-foreground">
          {completedCount}/{totalCount} completed
        </span>
      </div>
      <Progress value={progressPct} className="h-2" />
      <div className="space-y-2">
        {milestones.map((milestone) => {
          const status = milestoneReadOnlyStatus(milestone);
          return (
            <div
              key={milestone.id}
              className={cn(
                "flex items-center gap-2 rounded-lg border border-border bg-card p-3",
                milestone.completed && "opacity-60",
              )}
            >
              {milestone.completed ? (
                <Check className="h-4 w-4 text-green-600" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground" />
              )}
              <span
                className={cn(
                  "flex-1 text-sm",
                  milestone.completed && "line-through",
                )}
              >
                {milestone.title || (
                  <span className="italic text-muted-foreground">
                    Untitled milestone
                  </span>
                )}
              </span>
              {milestone.dueDate && (() => {
                const d = new Date(`${milestone.dueDate}T00:00:00`);
                if (Number.isNaN(d.getTime())) return null;
                return (
                  <span className="text-xs text-muted-foreground">
                    {d.toLocaleDateString()}
                  </span>
                );
              })()}
              <Badge variant={status.variant} className="shrink-0">
                {status.label}
              </Badge>
            </div>
          );
        })}
      </div>
    </div>
  );
}