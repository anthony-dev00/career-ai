import type { AuditEvent } from "./events";

export interface AuditSummaryContext {
  actorName: string | null;
  actorEmail: string | null;
  targetUserName: string | null;
  targetUserEmail: string | null;
  organizationName: string | null;
  metadata: Record<string, unknown> | null;
}

export interface AuditWriteInput {
  event: AuditEvent;
  organizationId: string | null;
  actorId: string | null;
  targetUserId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  correlationId?: string | null;
  /** When true, the same logical event is also recorded in AdminAuditLog. */
  crossPostToAdmin?: boolean;
}
