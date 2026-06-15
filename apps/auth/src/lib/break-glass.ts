import { prisma } from "@thorneai/db";
import { emitAuditEvent } from "./audit";

// ─── Shared Helper ────────────────────────────────────────────

/**
 * Revoke all password-based (non-SSO) refresh tokens for active org members.
 * Accepts a Prisma transaction client so callers can include this in a broader
 * atomic operation.
 */
async function revokePasswordSessionsForOrg(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  orgId: string,
): Promise<void> {
  const members = await tx.organizationMember.findMany({
    where: { organizationId: orgId, status: "ACTIVE", userId: { not: null } },
    select: { userId: true },
  });

  const userIds = members
    .map((m) => m.userId)
    .filter((id): id is string => id !== null);

  if (userIds.length > 0) {
    await tx.refreshToken.updateMany({
      where: {
        userId: { in: userIds },
        ssoIdentityId: null,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
        revokedReason: "BREAK_GLASS_DEACTIVATED",
      },
    });
  }
}

// ─── Activate ──────────────────────────────────────────────────

/**
 * Activate break-glass for an org: sets breakGlassActiveUntil on all enabled
 * SSO configs and emits a BREAK_GLASS_ACTIVATED audit event.
 */
export async function activateBreakGlass(
  orgId: string,
  adminId: string,
  durationHours: number = 24,
): Promise<{ activeUntil: Date }> {
  if (!Number.isFinite(durationHours) || durationHours <= 0) {
    throw new Error("durationHours must be a positive finite number");
  }

  const activeUntil = new Date(Date.now() + durationHours * 60 * 60 * 1000);

  const { count } = await prisma.ssoConfig.updateMany({
    where: { organizationId: orgId, enabled: true },
    data: {
      breakGlassActiveUntil: activeUntil,
      breakGlassActivatedBy: adminId,
    },
  });

  if (count === 0) {
    throw new Error("No enabled SSO configs found for this organization");
  }

  await emitAuditEvent({
    event: "BREAK_GLASS_ACTIVATED",
    organizationId: orgId,
    actorId: adminId,
    metadata: {
      activeUntil: activeUntil.toISOString(),
      durationHours,
    },
  });

  return { activeUntil };
}

// ─── Deactivate ────────────────────────────────────────────────

/**
 * Deactivate break-glass for an org: clears break-glass fields on SSO configs
 * and revokes all password-based (non-SSO) refresh tokens for org members.
 * Config clear + token revocations run inside a single transaction.
 */
export async function deactivateBreakGlass(orgId: string, adminId?: string): Promise<void> {
  const count = await prisma.$transaction(async (tx) => {
    const { count: updatedCount } = await tx.ssoConfig.updateMany({
      where: { organizationId: orgId, breakGlassActiveUntil: { not: null } },
      data: {
        breakGlassActiveUntil: null,
        breakGlassActivatedBy: null,
      },
    });

    if (updatedCount === 0) return 0;

    await revokePasswordSessionsForOrg(tx, orgId);
    return updatedCount;
  });

  if (count === 0) return;

  await emitAuditEvent({
    event: "BREAK_GLASS_DEACTIVATED",
    organizationId: orgId,
    actorId: adminId ?? null,
  });
}

// ─── Status Check ──────────────────────────────────────────────

/**
 * Check whether break-glass is currently active for an org.
 * Auto-deactivates (clears the fields + revokes sessions) if the period has expired.
 */
export async function isBreakGlassActive(orgId: string): Promise<boolean> {
  const now = new Date();

  // Fast path: any config with a non-expired break-glass window?
  const activeConfig = await prisma.ssoConfig.findFirst({
    where: {
      organizationId: orgId,
      enabled: true,
      breakGlassActiveUntil: { gt: now },
    },
    select: { id: true },
  });

  if (activeConfig) {
    return true;
  }

  // No active break-glass. Clean up any expired entries atomically:
  // only clear rows whose breakGlassActiveUntil has already passed, and
  // only revoke sessions if no active config remains after the cleanup.
  const cleaned = await prisma.$transaction(async (tx) => {
    const { count } = await tx.ssoConfig.updateMany({
      where: {
        organizationId: orgId,
        enabled: true,
        breakGlassActiveUntil: { not: null, lte: now },
      },
      data: {
        breakGlassActiveUntil: null,
        breakGlassActivatedBy: null,
      },
    });

    if (count === 0) return false;

    // Guard against a concurrent reactivation: only revoke sessions if no
    // config still has an active (future) break-glass window.
    const stillActive = await tx.ssoConfig.findFirst({
      where: {
        organizationId: orgId,
        enabled: true,
        breakGlassActiveUntil: { gt: now },
      },
      select: { id: true },
    });

    if (!stillActive) {
      await revokePasswordSessionsForOrg(tx, orgId);
    }

    return true;
  });

  if (cleaned) {
    await emitAuditEvent({
      event: "BREAK_GLASS_DEACTIVATED",
      organizationId: orgId,
      actorId: null,
      metadata: { autoExpired: true },
    });
  }

  return false;
}
