import { z } from "zod";

import { getErrorStatus } from "@/lib/server/provider-errors";

export function isRetryable(error: unknown): boolean {
  // Zod validation errors are deterministic and won't succeed on retry
  if (error instanceof z.ZodError) {
    return false;
  }

  const status = getErrorStatus(error);
  if (status === undefined) return true; // network error — retryable
  return status === 429 || status >= 500;
}

export function getRetryAfterMs(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "body" in error &&
    typeof error.body === "object" &&
    error.body !== null
  ) {
    const body = error.body as Record<string, unknown>;
    if (typeof body.retry_after === "number") {
      return body.retry_after * 1000;
    }
  }
  return undefined;
}
