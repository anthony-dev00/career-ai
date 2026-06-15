"use client";

import { cn } from "@/lib/utils";
import type { TaskFlowStatus } from "@/components/simulation/shared/scene-helpers";

const TASK_STATUS_LABEL: Record<TaskFlowStatus, string> = {
  completed: "Completed",
  unlocked: "Unlocked",
  drafting: "Drafting",
};

const TASK_STATUS_STYLES: Record<TaskFlowStatus, string> = {
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  unlocked: "border-primary/30 bg-primary/10 text-primary",
  drafting: "border-border bg-muted text-muted-foreground",
};

export function TaskStatusPill({ status }: { status: TaskFlowStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        TASK_STATUS_STYLES[status],
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          status === "completed" && "bg-emerald-500",
          status === "unlocked" && "bg-primary",
          status === "drafting" && "bg-muted-foreground",
        )}
      />
      {TASK_STATUS_LABEL[status]}
    </span>
  );
}
