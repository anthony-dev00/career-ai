import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@thorneai/db";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logSsoAuditEvent } from "@/lib/auth/audit-log";
import { createRateLimiter, getClientIp, getRateLimitKey } from "@/lib/auth/rate-limit";

const limiter = createRateLimiter("user/migrate", {
  maxTokens: 5,
  windowMs: 60_000,
});

const migrateSchema = z.object({
  personalEmail: z.string().trim().email("A valid email address is required."),
  /** Client must explicitly confirm the irreversible action. */
  confirm: z.literal(true, {
    errorMap: () => ({ message: "You must confirm the migration by setting confirm: true." }),
  }),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent") ?? "";

  const rl = await limiter.check(getRateLimitKey(request));
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
        },
      },
    );
  }

  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = migrateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Validation failed" },
        { status: 400 },
      );
    }

    const { personalEmail } = parsed.data;

    // Load current user
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, activeOrganizationId: true },
    });

    if (!user?.activeOrganizationId) {
      return NextResponse.json(
        { error: "You are not currently a member of any organization." },
        { status: 400 },
      );
    }

    const organizationId = user.activeOrganizationId;

    // Load org name for audit/logging
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true },
    });

    // Check email availability (skip if same as current)
    if (personalEmail.toLowerCase() !== user.email?.toLowerCase()) {
      const existingUser = await prisma.user.findUnique({
        where: { email: personalEmail.toLowerCase() },
        select: { id: true },
      });

      if (existingUser) {
        return NextResponse.json(
          { error: "This email address is already in use by another account." },
          { status: 409 },
        );
      }
    }

    // Find active membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
      select: { id: true, organizationId: true, userId: true, status: true },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "No active membership found." },
        { status: 400 },
      );
    }

    // Execute migration in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Remove org membership
      await tx.organizationMember.update({
        where: { id: membership.id },
        data: { status: "REMOVED" },
      });

      // 2. Deactivate class enrollments
      await tx.classEnrollment.updateMany({
        where: {
          studentId: userId,
          class: { organizationId },
          isActive: true,
        },
        data: { isActive: false },
      });

      // 3. Remove SSO identities tied to this org's SSO providers only.
      //    Other orgs' SSO links must be preserved for multi-org users.
      //
      //    NOTE: SsoIdentity has no ssoConfigId FK, so we cannot filter by
      //    config ID directly. Instead we resolve the org's SSO config IDs,
      //    map them to provider enum values, and subtract providers that the
      //    user still needs via other active org memberships. This is safe
      //    because SsoConfig enforces @@unique([organizationId, provider]).
      const orgSsoConfigs = await tx.ssoConfig.findMany({
        where: { organizationId },
        select: { id: true, provider: true },
      });

      if (orgSsoConfigs.length > 0) {
        const orgProviders = orgSsoConfigs.map((c) => c.provider);

        // Find providers the user still needs via OTHER active memberships.
        const otherOrgMemberships = await tx.organizationMember.findMany({
          where: { userId, status: "ACTIVE", organizationId: { not: organizationId } },
          select: { organizationId: true },
        });
        const otherOrgIds = otherOrgMemberships.map((m) => m.organizationId);

        const retainedProviders = new Set(
          otherOrgIds.length > 0
            ? (
                await tx.ssoConfig.findMany({
                  where: {
                    organizationId: { in: otherOrgIds },
                    provider: { in: orgProviders }, // only check overlapping providers
                  },
                  select: { provider: true },
                })
              ).map((c) => c.provider)
            : [],
        );

        // Only delete identities for providers exclusive to the departing org.
        const exclusiveProviders = orgProviders.filter(
          (p) => !retainedProviders.has(p),
        );

        if (exclusiveProviders.length > 0) {
          await tx.ssoIdentity.deleteMany({
            where: { userId, provider: { in: exclusiveProviders } },
          });
        }
      }

      // 4. Update user email and clear active org
      await tx.user.update({
        where: { id: userId },
        data: {
          email: personalEmail.toLowerCase(),
          activeOrganizationId: null,
        },
      });
    });

    logger.info(
      {
        userId,
        organizationId,
        orgName: org?.name,
        newEmail: personalEmail,
        event: "ACCOUNT_MIGRATED",
      },
      "User migrated out of organization",
    );

    void logSsoAuditEvent({
      action: "auth.account.migrated",
      result: "success",
      userId,
      organizationId,
      ipAddress: ip,
      userAgent,
      metadata: { newEmail: personalEmail, orgName: org?.name },
    }).catch((err) =>
      logger.error({ error: String(err) }, "[audit-log] auth.account.migrated failed"),
    );

    return NextResponse.json({
      success: true,
      migrated: true,
      message: `You have been removed from ${org?.name ?? "the organization"}. Please sign in again with your new email.`,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This email address is already in use by another account." },
        { status: 409 },
      );
    }
    return apiErrorResponse(error, {
      fallbackMessage: "Account migration failed. Please try again.",
      logTag: "[user/migrate][POST]",
    });
  }
}
