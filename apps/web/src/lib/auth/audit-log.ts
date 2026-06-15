/**
 * Audit logging helper for SSO / auth events.
 *
 * Fire-and-forget POST to the internal audit API at apps/auth.
 * Uses INTERNAL_API_KEY for authentication (same pattern as lib/admin/sso/auth-proxy.ts).
 */

import { logger } from "@/lib/logger";

export interface AuditEventOptions {
  organizationId?: string | null;
  userId?: string | null;
  action: string;
  result: "success" | "failure";
  ipAddress: string;
  userAgent: string;
  metadata?: Record<string, unknown>;
}

export async function logSsoAuditEvent(opts: AuditEventOptions): Promise<void> {
  const AUTH_APP_URL = process.env.AUTH_APP_URL;
  const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

  if (!AUTH_APP_URL || !INTERNAL_API_KEY) {
    logger.warn(
      { action: opts.action },
      "[audit-log] AUTH_APP_URL or INTERNAL_API_KEY not configured — skipping audit event",
    );
    return;
  }

  const url = `${AUTH_APP_URL}/api/audit/events`;

  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": INTERNAL_API_KEY,
      },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        organizationId: opts.organizationId ?? undefined,
        userId: opts.userId ?? undefined,
        action: opts.action,
        result: opts.result,
        ipAddress: opts.ipAddress,
        userAgent: opts.userAgent,
        metadata: opts.metadata ?? undefined,
        timestamp: new Date().toISOString(),
      }),
    });
  } catch (err) {
    // Swallow network errors — audit logging is best-effort and must never
    // break the calling request. Callers wrap with `.catch()` too, but this
    // inner guard prevents unhandled rejections if a future caller forgets.
    logger.warn(
      { error: String(err), action: opts.action },
      "[audit-log] Failed to send audit event",
    );
  }
}
