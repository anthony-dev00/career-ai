"use client";

import { AlertTriangle } from "lucide-react";

interface UsageLimitBannerProps {
  type: "pool_exhausted" | "cap_reached" | "rate_limited" | "concurrency_limit" | "contract_expired" | "member_suspended";
  resetsAt: string | null;
  adminEmail?: string | null;
  message?: string | null;
}

function formatResetDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function getBannerContent(type: UsageLimitBannerProps["type"]): { heading: string; body: string } {
  switch (type) {
    case "pool_exhausted":
      return {
        heading: "Practice sessions unavailable",
        body: "New sessions cannot be started right now. Please try again later or contact your instructor.",
      };
    case "cap_reached":
      return {
        heading: "Session limit reached",
        body: "You have reached your usage limit. Contact your instructor for more information.",
      };
    case "rate_limited":
      return {
        heading: "You've been incredibly productive today",
        body: "Practice sessions will be available again soon.",
      };
    case "concurrency_limit":
      return {
        heading: "Keep the momentum going",
        body: "You're already making progress in another session. Finish or end that one, and you'll be ready to start the next.",
      };
    case "contract_expired":
      return {
        heading: "Practice access is paused for now",
        body: "Your organization's access window has ended. Your organization administrator can help restore it.",
      };
    case "member_suspended":
      return {
        heading: "Practice is paused for now",
        body: "Your instructor can help you get back into sessions.",
      };
  }
}

export function UsageLimitBanner({
  type,
  resetsAt,
  adminEmail,
  message,
}: UsageLimitBannerProps) {
  const { heading, body } = getBannerContent(type);
  const resolvedBody = message?.trim() || body;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
        <div className="flex-1 space-y-1">
          <p className="text-sm font-semibold text-foreground">{heading}</p>
          <p className="text-sm text-muted-foreground">{resolvedBody}</p>
          {resetsAt && (
            <p className="text-xs text-muted-foreground">
              Resets on {formatResetDate(resetsAt)}.
            </p>
          )}
        </div>
        {adminEmail ? (
          <a
            href={`mailto:${adminEmail}`}
            className="mt-3 shrink-0 rounded-lg bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
          >
            Contact Admin
          </a>
        ) : (
          <button
            type="button"
            title="Contact your organization administrator for assistance"
            className="mt-3 shrink-0 rounded-lg bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
            onClick={() => {
              /* No admin email available */
            }}
          >
            Contact Admin
          </button>
        )}
      </div>
    </div>
  );
}
