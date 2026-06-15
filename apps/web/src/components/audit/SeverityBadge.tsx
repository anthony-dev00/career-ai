import * as React from "react";

import { cn } from "@/lib/utils";

export type AuditSeverity = "info" | "warning" | "critical";

interface SeverityBadgeProps {
  severity: AuditSeverity | string | null | undefined;
  /**
   * Optional override label. Defaults to the severity name when omitted.
   */
  label?: string;
  className?: string;
}

const SEVERITY_STYLES: Record<AuditSeverity, string> = {
  info: "bg-blue-50 text-blue-700 border-blue-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  critical: "bg-red-50 text-red-700 border-red-200",
};

const SEVERITY_LABELS: Record<AuditSeverity, string> = {
  info: "Info",
  warning: "Warning",
  critical: "Critical",
};

function normalizeSeverity(value: unknown): AuditSeverity {
  if (value === "warning" || value === "critical" || value === "info") {
    return value;
  }
  return "info";
}

export function SeverityBadge({ severity, label, className }: SeverityBadgeProps) {
  const normalized = normalizeSeverity(severity);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        SEVERITY_STYLES[normalized],
        className,
      )}
    >
      {label ?? SEVERITY_LABELS[normalized]}
    </span>
  );
}

export function getSeverityChipClasses(
  severity: AuditSeverity | string | null | undefined,
): string {
  return SEVERITY_STYLES[normalizeSeverity(severity)];
}
