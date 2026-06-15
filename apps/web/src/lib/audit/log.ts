/**
 * Web-tier audit emitter — direct DB writes via the consolidated helpers.
 *
 * Mirrors `apps/auth/src/lib/audit.ts`. Exposes the same `emitAuditEvent`
 * and `emitAdminAuditEvent` signatures so call sites can move between the
 * two tiers without touching argument shape.
 *
 * Reasons for two copies (rather than a shared package):
 * - Each tier owns its own Prisma client instance (different connection
 *   pooling, logging, lifecycle hooks).
 * - Each tier has its own logger surface (Pino on auth, console on web).
 * - The shared label map / event types live in `@thorneai/types/audit`, so
 *   the only duplicated logic here is the thin glue between the helper
 *   contract and the tier-local Prisma client.
 */
import { randomUUID } from "node:crypto";
import {
  ActorType,
  type Prisma,
  type SsoAuditEvent,
} from "@thorneai/db";
import { AUDIT_ACTION_META, type AuditWriteInput } from "@thorneai/types/audit";

import { prisma } from "@/lib/prisma";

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
 * never join against the user/org tables. Optionally cross-posts to
 * AdminAuditLog inside a single transaction when `crossPostToAdmin` is set.
 */
export async function emitAuditEvent(
  input: AuditWriteInput,
): Promise<{ correlationId: string }> {
  const meta = AUDIT_ACTION_META[input.event];
  if (!meta) {
    console.error("[audit] emitAuditEvent: unknown event", { event: input.event });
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
    console.error("[audit] emitAdminAuditEvent: unknown event", { event: input.event });
    throw new Error(`Unknown audit event: ${input.event}`);
  }
  const names = await resolveNames(input);
  const correlationId = input.correlationId ?? randomUUID();
  const summary = meta.summary({ ...names, metadata: input.metadata ?? null });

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
