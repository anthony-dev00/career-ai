import type React from "react";
import { CheckCircle, Circle, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type CurriculumProgressStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "COMPLETED";

interface CompletionBadgeProps {
  status: CurriculumProgressStatus;
  className?: string;
}

type StatusConfig = {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  className: string;
};

const STATUS_CONFIGS: Record<CurriculumProgressStatus, StatusConfig> = {
  NOT_STARTED: {
    label: "Not Started",
    Icon: Circle,
    className: "bg-secondary/50 text-muted-foreground hover:bg-secondary/50",
  },
  IN_PROGRESS: {
    label: "In Progress",
    Icon: Clock,
    className:
      "bg-primary/10 text-primary border-primary/20 hover:bg-primary/10",
  },
  COMPLETED: {
    label: "Completed",
    Icon: CheckCircle,
    className:
      "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/10",
  },
};

export function CompletionBadge({ status, className }: CompletionBadgeProps) {
  const { label, Icon, className: statusClassName } = STATUS_CONFIGS[status];

  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 font-medium",
        statusClassName,
        className,
      )}
    >
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}
