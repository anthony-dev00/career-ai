import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, isOrgScoped, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendUserInviteEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { OrganizationMemberStatus } from "@thorneai/db";

/**
 * Workspace-admin invite endpoint.
 *
 * GET — Read-only audit listing of org-scoped UserInvites across orgs the
 *       caller is allowed to see (used by support).
 *
 * POST — Workspace-admin bootstrap of ORG_ADMINs ONLY. STUDENT and TEACHER
 *        invites are deliberately rejected here — those flow through the
 *        org-admin self-serve endpoint at /api/organization/invites
 *        (requireOrgAdmin) so the customer's own admin manages their
 *        end-users. FERPA boundary: Thorne staff bootstrap the customer's
 *        first administrator(s); the customer's admin handles everyone else.
 *
 * The role is enforced server-side regardless of the request body — the
 * UserInviteForm's hardcoded "ORG_ADMIN" body field is convenience, not
 * trust.
 */
const inviteListQuerySchema = z.object({
  organizationId: z.string().optional(),
  status: z.enum(["all", "pending", "redeemed", "expired", "revoked"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.STUDENT_VIEW);

    const url = new URL(request.url);
    const parsed = inviteListQuerySchema.safeParse({
      organizationId: url.searchParams.get("organizationId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query params." }, { status: 400 });
    }

    const { organizationId, status, page, pageSize } = parsed.data;

    const orgScoped = isOrgScoped(context.role);

    if (orgScoped) {
      if (organizationId && !context.assignedOrganizationIds.includes(organizationId)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const effectiveOrganizationIds: string[] | null = orgScoped
      ? (organizationId ? [organizationId] : context.assignedOrganizationIds)
      : organizationId
        ? [organizationId]
        : null;

    const now = new Date();
    const where = {
      // List org-scoped invites only. Admin invites (adminRole IS NOT NULL,
      // organizationId IS NULL) are managed through /api/admin/admins/invite.
      adminRole: null,
      ...(effectiveOrganizationIds
        ? { organizationId: { in: effectiveOrganizationIds } }
        : { organizationId: { not: null } }),
      ...(status === "pending"
        ? { redeemedAt: null, revokedAt: null, expiresAt: { gt: now } }
        : status === "redeemed"
          ? { redeemedAt: { not: null } }
          : status === "expired"
            ? { redeemedAt: null, revokedAt: null, expiresAt: { lte: now } }
            : status === "revoked"
              ? { revokedAt: { not: null } }
              : {}),
    };

    const [total, invites] = await prisma.$transaction([
      prisma.userInvite.count({ where }),
      prisma.userInvite.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { organization: { select: { id: true, name: true } } },
      }),
    ]);

    return NextResponse.json({
      invites: invites.map((invite) => ({
        id: invite.id,
        email: invite.email,
        name: invite.name,
        // Filtered above to org-scoped invites; non-null assert is safe.
        organizationId: invite.organizationId!,
        organizationName: invite.organization!.name,
        expiresAt: invite.expiresAt.toISOString(),
        createdAt: invite.createdAt.toISOString(),
        redeemedAt: invite.redeemedAt?.toISOString() ?? null,
        status:
          invite.revokedAt !== null
            ? "revoked"
            : invite.redeemedAt !== null
              ? "redeemed"
              : invite.expiresAt.getTime() < now.getTime()
                ? "expired"
                : "pending",
        revokedAt: invite.revokedAt?.toISOString() ?? null,
      })),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      filters: { organizationId, status },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load invites.",
      logTag: "[admin/invites][GET]",
    });
  }
}

// ─── POST: workspace-admin ORG_ADMIN bootstrap ───────────────────────────

const orgAdminInviteSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  organizationId: z.string().min(1),
  // Body MUST claim ORG_ADMIN — anything else is a 400. We force it again
  // server-side when writing the OrganizationMember row.
  role: z.literal("ORG_ADMIN").optional(),
  resend: z.boolean().optional(),
});

const INVITE_TTL_MS = 21 * 24 * 60 * 60 * 1000; // 21 days, matches admin path

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = orgAdminInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload" },
        { status: 400 },
      );
    }

    const { email, name, organizationId, resend } = parsed.data;
    // ORG_EDIT is the workspace-admin-tier gate — same permission that lets
    // them edit the org's other settings. Org-scoped admins are constrained
    // to their assigned orgs by the second arg.
    const context = await requireAdminPermission(
      PERMISSIONS.ORG_EDIT,
      organizationId,
    );

    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true },
    });
    if (!organization) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 },
      );
    }

    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const token = generateInviteToken();
    const lowerEmail = email.toLowerCase();

    const invite = await prisma.$transaction(async (tx) => {
      // Dedupe against active (non-revoked, non-redeemed, non-expired) invites
      // for the same (org, email) pair. Without `resend: true`, return the
      // existing invite as-is rather than rotating its token.
      let existing = await tx.userInvite.findFirst({
        where: {
          email: lowerEmail,
          organizationId,
          revokedAt: null,
          redeemedAt: null,
          expiresAt: { gt: new Date() },
        },
      });

      // Always upsert the membership row to ORG_ADMIN. If the email already
      // appeared under a different role (e.g. an old TEACHER invite from
      // before the FERPA refactor), this corrects it to the bootstrap role.
      await tx.organizationMember.upsert({
        where: {
          organizationId_invitedEmail: {
            organizationId,
            invitedEmail: lowerEmail,
          },
        },
        create: {
          organizationId,
          invitedEmail: lowerEmail,
          role: "ORG_ADMIN",
          status: OrganizationMemberStatus.INVITED,
          invitedByUserId: context.adminId,
          joinedAt: null,
        },
        update: {
          role: "ORG_ADMIN",
          status: OrganizationMemberStatus.INVITED,
          invitedByUserId: context.adminId,
          joinedAt: null,
        },
      });

      if (existing && !resend) {
        return existing;
      }

      if (existing) {
        existing = await tx.userInvite.update({
          where: { id: existing.id },
          data: {
            name,
            token,
            expiresAt,
            redeemedAt: null,
            createdByUserId: context.adminId,
          },
        });
      } else {
        existing = await tx.userInvite.create({
          data: {
            email: lowerEmail,
            name,
            organizationId,
            token,
            expiresAt,
            createdByUserId: context.adminId,
          },
        });
      }
      return existing;
    });

    // Cross-cutting audit: workspace staff acting on a tenant org.
    // `crossPostToAdmin: true` writes one row to OrganizationAuditLog AND
    // one to AdminAuditLog under a SHARED correlationId inside a single
    // transaction — so the org admin sees "your org admin Jane was invited
    // by Thorne support" and the Thorne staff trail links back.
    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId,
      actorId: context.adminId,
      metadata: {
        targetEmail: lowerEmail,
        role: "ORG_ADMIN",
        bootstrap: true,
        invitedByPlatform: true,
      },
      crossPostToAdmin: true,
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";
    const signupUrl = `${baseUrl}/auth/invite/${invite.token}`;
    void sendUserInviteEmail({
      to: invite.email,
      name: invite.name,
      signupUrl,
      expiresAt,
    }).catch((error) => {
      logger.error(
        { error: String(error) },
        "[admin/invites] failed to send invite email",
      );
    });

    return NextResponse.json({
      invite: {
        id: invite.id,
        email: invite.email,
        name: invite.name,
        organizationId,
        organizationName: organization.name,
        expiresAt: invite.expiresAt.toISOString(),
        createdAt: invite.createdAt.toISOString(),
        // Returned so the admin dashboard can surface a "copy link" button
        // as a fallback when the invite email fails to deliver.
        redeemUrl: signupUrl,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create invite.",
      logTag: "[admin/invites][POST]",
    });
  }
}
