"use client";

import { UsageLimitBanner } from "@/components/usage/UsageLimitBanner";
import type { SessionError } from "@/lib/session-errors";

interface SessionErrorDisplayProps {
  error: SessionError | null;
  className?: string;
}

/**
 * Inline error display for session-creation forms.
 *
 * - `usage_limit` → renders `UsageLimitBanner` (amber, with heading + body)
 * - `generic`     → renders rose inline error box
 */
export function SessionErrorDisplay({ error, className }: SessionErrorDisplayProps) {
  if (!error) return null;

  if (error.kind === "usage_limit") {
    return (
      <div className={className}>
        <UsageLimitBanner
          type={error.type}
          resetsAt={error.resetsAt}
          message={error.message}
        />
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 ${className ?? ""}`}
    >
      {error.message}
    </div>
  );
}
