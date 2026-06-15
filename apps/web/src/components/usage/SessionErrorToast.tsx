"use client";

import toast from "react-hot-toast";
import { AlertTriangle, X } from "lucide-react";
import type { SessionError } from "@/lib/session-errors";
import { getSessionErrorCopy } from "@/lib/session-errors";

// ── Toast component ────────────────────────────────────────────────────

function formatResetDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

interface SessionErrorToastProps {
  toastId: string;
  type: SessionError & { kind: "usage_limit" };
}

export function SessionErrorToast({ toastId, type }: SessionErrorToastProps) {
  const { heading, body } = getSessionErrorCopy(type.type);
  const resolvedBody = type.message?.trim() || body;

  return (
    <div className="w-[380px] rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold text-foreground">{heading}</p>
          <p className="text-sm text-muted-foreground">{resolvedBody}</p>
          {type.resetsAt && (
            <p className="text-xs text-muted-foreground">
              Resets on {formatResetDate(type.resetsAt)}.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => toast.dismiss(toastId)}
          className="shrink-0 rounded-md p-1 text-amber-600 transition-colors hover:bg-amber-100"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ── showSessionError ───────────────────────────────────────────────────

/**
 * Fire a toast notification for a session error.
 *
 * - Usage-limit errors: persistent custom toast (must be dismissed)
 * - Generic errors: standard error toast (8 s)
 */
export function showSessionError(error: SessionError): void {
  if (error.kind === "usage_limit") {
    toast.custom(
      (t) => <SessionErrorToast toastId={t.id} type={error} />,
      { duration: Infinity, id: `session-error-${error.type}` },
    );
    return;
  }

  toast.error(error.message, { duration: 8000 });
}
