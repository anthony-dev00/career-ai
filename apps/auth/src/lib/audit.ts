import { randomUUID } from "node:crypto";
import {
  prisma,
  ActorType,
  type Prisma,
  type SsoAuditEvent,
} from "@thorneai/db";
import { AUDIT_ACTION_META, type AuditWriteInput } from "@thorneai/types/audit";
import type { FastifyRequest } from "fastify";
import { logger } from "./logger";

interface ResolvedNames {
  actorEmail: string | null;
  actorName: string | null;
  targetUserEmail: string | null;
  targetUserName: string | null;
  organizationName: string | null;
}

async function resolveNames(input: AuditWriteInput): Promise<ResolvedNames> {
  const userIds = [input.actorId, input.targetUserId].filter(
    (x): x is string => Boolean(x),
  );
  const [users, org] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
    input.organizationId
      ? prisma.organization.findUnique({
          where: { id: input.organizationId },
          select: { name: true },
        })
      : Promise.resolve(null),
  ]);
  const map = new Map(users.map((u) => [u.id, u]));
  const actor = input.actorId ? map.get(input.actorId) : null;
  const target = input.targetUserId ? map.get(input.targetUserId) : null;
  return {
    actorEmail: actor?.email ?? null,
    actorName: actor?.name ?? null,
    targetUserEmail: target?.email ?? null,
    targetUserName: target?.name ?? null,
    organizationName: org?.name ?? null,
  };
}

/**
 * Org-internal audit emission. Always writes to OrganizationAuditLog.
 *
 * Denormalizes actor/target/org names at write time so downstream queries
 * never join against the user/org tables (which would expose post-rename
 * values). Optionally cross-posts to AdminAuditLog inside a single
 * transaction when `crossPostToAdmin` is set.
 */
export async function emitAuditEvent(
  input: AuditWriteInput,
): Promise<{ correlationId: string }> {
  const meta = AUDIT_ACTION_META[input.event];
  if (!meta) {
    logger.error({ event: input.event }, "emitAuditEvent: unknown event");
    throw new Error(`Unknown audit event: ${input.event}`);
  }
  const names = await resolveNames(input);
  const correlationId = input.correlationId ?? randomUUID();
  const summary = meta.summary({
    ...names,
    metadata: input.metadata ?? null,
  });

  const orgData: Prisma.OrganizationAuditLogUncheckedCreateInput = {
    organizationId: input.organizationId ?? null,
    userId: input.targetUserId ?? null,
    actorId: input.actorId ?? null,
    actorType: ActorType.USER,
    event: input.event as SsoAuditEvent,
    category: meta.category,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    metadata: (input.metadata ?? null) as Prisma.InputJsonValue,
    actorEmail: names.actorEmail,
    actorName: names.actorName,
    targetUserId: input.targetUserId ?? null,
    targetUserEmail: names.targetUserEmail,
    targetUserName: names.targetUserName,
    organizationName: names.organizationName,
    actionLabel: meta.label,
    summary,
    correlationId,
  };
  const orgWrite = prisma.organizationAuditLog.create({ data: orgData });

  if (input.crossPostToAdmin && input.actorId) {
    const adminData: Prisma.AdminAuditLogUncheckedCreateInput = {
      adminId: input.actorId,
      organizationId: input.organizationId ?? null,
      action: input.event,
      target: input.targetUserId ?? "",
      details: (input.metadata ?? null) as Prisma.InputJsonValue,
      actorEmail: names.actorEmail,
      actorName: names.actorName,
      targetUserId: input.targetUserId ?? null,
      targetUserEmail: names.targetUserEmail,
      targetUserName: names.targetUserName,
      organizationName: names.organizationName,
      actionLabel: meta.label,
      summary,
      correlationId,
    };
    await prisma.$transaction([
      orgWrite,
      prisma.adminAuditLog.create({ data: adminData }),
    ]);
  } else {
    await orgWrite;
  }

  return { correlationId };
}

/**
 * Platform-staff (Thorne) audit emission. Writes only to AdminAuditLog.
 */
export async function emitAdminAuditEvent(
  input: AuditWriteInput,
): Promise<{ correlationId: string }> {
  const meta = AUDIT_ACTION_META[input.event];
  if (!meta) {
    logger.error({ event: input.event }, "emitAdminAuditEvent: unknown event");
    throw new Error(`Unknown audit event: ${input.event}`);
  }
  const names = await resolveNames(input);
  const correlationId = input.correlationId ?? randomUUID();
  const summary = meta.summary({
    ...names,
    metadata: input.metadata ?? null,
  });

  const adminData: Prisma.AdminAuditLogUncheckedCreateInput = {
    adminId: input.actorId ?? "system",
    organizationId: input.organizationId ?? null,
    action: input.event,
    target: input.targetUserId ?? "",
    details: (input.metadata ?? null) as Prisma.InputJsonValue,
    actorEmail: names.actorEmail,
    actorName: names.actorName,
    targetUserId: input.targetUserId ?? null,
    targetUserEmail: names.targetUserEmail,
    targetUserName: names.targetUserName,
    organizationName: names.organizationName,
    actionLabel: meta.label,
    summary,
    correlationId,
  };
  await prisma.adminAuditLog.create({ data: adminData });

  return { correlationId };
}

/**
 * Convenience: extract IP and user agent from a Fastify request.
 */
export function captureRequestContext(request: FastifyRequest): {
  ipAddress: string;
  userAgent: string;
} {
  return {
    ipAddress: request.ip,
    userAgent: request.headers["user-agent"] ?? "unknown",
  };
}

export interface AuditLogFilters {
  organizationId?: string;
  userId?: string;
  event?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  limit?: number;
}

/**
 * Query audit logs with filters and cursor-based pagination.
 *
 * Reads from `OrganizationAuditLog` — the consolidated table that replaced
 * `SsoAuditLog` in the audit-logs human-readable rework.
 */
export async function queryAuditLogs(filters: AuditLogFilters) {
  const limit = Math.min(filters.limit ?? 50, 200);

  const where: Prisma.OrganizationAuditLogWhereInput = {};
  if (filters.organizationId) where.organizationId = filters.organizationId;
  if (filters.userId) where.userId = filters.userId;
  if (filters.event) where.event = filters.event as SsoAuditEvent;

  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from && { gte: filters.from }),
      ...(filters.to && { lte: filters.to }),
    };
  }

  const logs = await prisma.organizationAuditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit + 1,
    ...(filters.cursor && {
      cursor: { id: filters.cursor },
      skip: 1,
    }),
  });

  const hasMore = logs.length > limit;
  const results = hasMore ? logs.slice(0, limit) : logs;
  const nextCursor = hasMore ? results[results.length - 1]?.id : undefined;

  return { logs: results, nextCursor, hasMore };
}
