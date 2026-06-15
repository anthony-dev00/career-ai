import { CheckCircle, Clock, ExternalLink } from "lucide-react";
import { Button, Pill } from "@instructure/ui";
import { cn } from "@/lib/utils";
import { TOOL_RESULTS_ROUTE } from "@/lib/curriculum/constants";
import type { CurriculumToolType } from "@/lib/curriculum/types";

function toolResultsPath(toolType: CurriculumToolType, sessionId: string): string {
  const base = TOOL_RESULTS_ROUTE[toolType];
  if (!base) return "#";
  return `${base}/${sessionId}/results`;
}

export interface ToolCompletionCardProps {
  toolType: CurriculumToolType;
  toolLabel: string;
  sessionId: string;
  /** 0–100, or null if not scored */
  score: number | null;
  completedAt: string | Date | null;
  className?: string;
}

export function ToolCompletionCard({
  toolType,
  toolLabel,
  sessionId,
  score,
  completedAt,
  className,
}: ToolCompletionCardProps) {
  const detailsHref = toolResultsPath(toolType, sessionId);

  const formattedDate = completedAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(completedAt))
    : null;

  const scorePillColor: "success" | "warning" | "info" =
    score === null ? "info" : score >= 70 ? "success" : "warning";

  return (
    <div
      className={cn(
        "rounded-xl border border-success/30 bg-success/5 p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-success" />
            <span className="text-sm font-semibold text-success">
              {toolLabel} Completed
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {score !== null && (
              <Pill color={scorePillColor}>Score: {score}%</Pill>
            )}
            {formattedDate && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {formattedDate}
              </span>
            )}
          </div>
        </div>

        {/* Full-width on mobile, shrink on sm+ */}
        <Button
          color="secondary"
          size="small"
          href={detailsHref}
          as="a"
          renderIcon={<ExternalLink className="h-3.5 w-3.5" />}
        >
          View Details
        </Button>
      </div>
    </div>
  );
}
