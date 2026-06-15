import { NextResponse } from "next/server";
import { z } from "zod";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Org-admin endpoint to change an OrganizationMember's role within the
 * caller's own organization. Force-scopes the member lookup to the
 * session organizationId.
 *
 * Invariant: at least one ACTIVE ORG_ADMIN must remain. Demoting the sole
 * remaining ORG_ADMIN (typically the caller demoting themselves) returns
 * 400 — orgs that lose their last admin become unreachable for self-serve
 * recovery.
 *
 * The transition itself is wrapped in a SERIALIZABLE transaction so the
 * "is this the last ORG_ADMIN?" count cannot race against a concurrent
 * demote in another request.
 */

type RouteContext = { params: Promise<{ memberId: string }> };

const putBodySchema = z.object({
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]),
});

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { memberId } = await context.params;
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const parsed = putBodySchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Invalid payload — role must be STUDENT, TEACHER, or ORG_ADMIN.",
        },
        { status: 400 },
      );
    }
    const { role: nextRole } = parsed.data;

    const result = await prisma.$transaction(
      async (tx) => {
        const member = await tx.organizationMember.findFirst({
          where: { id: memberId, organizationId, status: "ACTIVE" },
          select: { id: true, role: true },
        });

        if (!member) {
          return { kind: "not-found" as const };
        }

        // No-op transitions are allowed and idempotent — nothing to count.
        if (member.role === nextRole) {
          const unchanged = await tx.organizationMember.findUnique({
            where: { id: memberId },
            select: {
              id: true,
              role: true,
              userId: true,
              organizationId: true,
            },
          });
          return {
            kind: "ok" as const,
            member: unchanged,
            previousRole: member.role,
            changed: false,
          };
        }

        // Demoting an ORG_ADMIN: enforce "at least one remains" globally
        // for the org. The org that loses its last ORG_ADMIN becomes
        // unreachable for self-serve recovery, so this is a hard 400.
        if (member.role === "ORG_ADMIN" && nextRole !== "ORG_ADMIN") {
          const remainingAdmins = await tx.organizationMember.count({
            where: {
              organizationId,
              status: "ACTIVE",
              role: "ORG_ADMIN",
              id: { not: member.id },
            },
          });
          if (remainingAdmins === 0) {
            return { kind: "last-admin" as const };
          }
        }

        const updated = await tx.organizationMember.update({
          where: { id: memberId },
          data: { role: nextRole },
          select: {
            id: true,
            role: true,
            userId: true,
            organizationId: true,
          },
        });
        return {
          kind: "ok" as const,
          member: updated,
          previousRole: member.role,
          changed: true,
        };
      },
      { isolationLevel: "Serializable" },
    );

    if (result.kind === "not-found") {
      return NextResponse.json(
        { error: "Member not found." },
        { status: 404 },
      );
    }
    if (result.kind === "last-admin") {
      return NextResponse.json(
        {
          error:
            "Organization must retain at least one ORG_ADMIN. Promote another member first.",
        },
        { status: 400 },
      );
    }

    if (result.changed && result.member) {
      void emitAuditEvent({
        event: "MEMBER_ROLE_CHANGED",
        organizationId,
        actorId: callerUserId,
        targetUserId: result.member.userId ?? null,
        ipAddress: request.headers.get("x-forwarded-for") ?? null,
        userAgent: request.headers.get("user-agent") ?? null,
        metadata: { from: result.previousRole, to: result.member.role },
      }).catch((err) =>
        logger.error(
          { error: String(err) },
          "[audit] MEMBER_ROLE_CHANGED emit failed",
        ),
      );
    }

    return NextResponse.json({ member: result.member });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to change member role.",
      logTag: "[organization/members/:memberId/role][PUT]",
    });
  }
}
