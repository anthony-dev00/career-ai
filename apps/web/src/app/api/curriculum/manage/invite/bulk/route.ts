import { OrganizationMemberRole, OrganizationMemberStatus } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { canInviteCurriculumRole } from "@/lib/curriculum/permissions";
import { getOrgVerifiedSsoDomains } from "@/lib/sso/domain-check";
import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { sendUserInviteEmail } from "@/lib/resend";
import { getUser } from "@/utils/auth";
import { notifyOrgAdminsMemberInvited } from "@/lib/notifications/service";

const bulkInviteSchema = z.object({
  invites: z
    .array(
      z.object({
        email: z.string().email(),
        role: z.nativeEnum(OrganizationMemberRole),
        name: z.string().optional(),
        // Student-only flag. Quietly ignored by the handler when role !==
        // STUDENT so the caller can send a uniform array shape regardless
        // of role. Optional so legacy callers (no IDD column / no toggle)
        // keep working with a default of false.
        isIDD: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(100),
});

type BulkResult = {
  email: string;
  status: "sent" | "already_exists" | "forbidden";
  message?: string;
};

/**
 * Handle bulk invitations of users to a curriculum organization.
 *
 * Processes a validated list of invite entries, creating or updating invite tokens and invited memberships, recording audit entries, queuing outbound invite emails, and emitting in-app notifications for organization admins.
 *
 * @returns A NextResponse with `data` containing `results` (array of per-email outcomes: `{ email, status, message? }`) and `summary` (counts: `sent`, `alreadyExists`, `forbidden`, `total`). The route also returns `401` if the caller is unauthorized and `400` for an invalid payload.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) {
      return access.response;
    }
    const { membership } = access;

    const parsed = bulkInviteSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const expiresAt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const verifiedSsoDomains = await getOrgVerifiedSsoDomains(membership.organizationId);
    const results: BulkResult[] = [];
    const emailsToSend: { to: string; name: string; signupUrl: string }[] = [];
    const inAppInvites: { organizationId: string; email: string }[] = [];

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";

    await prisma.$transaction(async (tx) => {
      for (const entry of parsed.data.invites) {
        const email = entry.email.toLowerCase();

        // Enforce role permission (e.g. TEACHER can only invite STUDENT)
        if (!canInviteCurriculumRole(membership.role, entry.role)) {
          results.push({ email, status: "forbidden", message: "Insufficient permissions for this role" });
          continue;
        }

        if (verifiedSsoDomains.length > 0) {
          const emailDomain = email.split("@")[1]?.toLowerCase() ?? "";
          if (!verifiedSsoDomains.includes(emailDomain)) {
            results.push({
              email,
              status: "forbidden",
              message: "Email domain not permitted by SSO policy",
            });
            continue;
          }
        }

        // Check if already an active member.
        // Must check both invitedEmail (invite-flow) AND userId (direct-join flow,
        // where invitedEmail may be null).
        const existingUser = await tx.user.findUnique({
          where: { email },
          select: { id: true },
        });
        const existingMember = await tx.organizationMember.findFirst({
          where: {
            organizationId: membership.organizationId,
            OR: [
              // Matched via invite email
              {
                invitedEmail: email,
                OR: [
                  { userId: { not: null } },
                  { status: OrganizationMemberStatus.ACTIVE },
                ],
              },
              // Matched via userId (members who joined without an invite link)
              ...(existingUser
                ? [{ userId: existingUser.id, status: OrganizationMemberStatus.ACTIVE }]
                : []),
            ],
          },
          select: { id: true },
        });

        if (existingMember) {
          results.push({ email, status: "already_exists", message: "Already a member" });
          continue;
        }

        // Check for active invite
        const activeInvite = await tx.userInvite.findFirst({
          where: {
            email,
            organizationId: membership.organizationId,
            revokedAt: null,
            redeemedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        });

        const inviteName = entry.name?.trim() || email.split("@")[0] || email;
        const token = generateInviteToken();
        const isIDD =
          entry.role === OrganizationMemberRole.STUDENT
            ? (entry.isIDD ?? false)
            : false;

        const invite = activeInvite
          ? await tx.userInvite.update({
              where: { id: activeInvite.id },
              data: { token, expiresAt, name: inviteName, isIDD },
              select: { id: true, token: true, email: true, name: true },
            })
          : await tx.userInvite.create({
              data: {
                token,
                email,
                name: inviteName,
                organizationId: membership.organizationId,
                expiresAt,
                isIDD,
              },
              select: { id: true, token: true, email: true, name: true },
            });

        await tx.organizationMember.upsert({
          where: {
            organizationId_invitedEmail: {
              organizationId: membership.organizationId,
              invitedEmail: email,
            },
          },
          create: {
            organizationId: membership.organizationId,
            invitedEmail: email,
            status: OrganizationMemberStatus.INVITED,
            role: entry.role,
            isIDD,
            joinedAt: null,
          },
          update: {
            status: OrganizationMemberStatus.INVITED,
            role: entry.role,
            isIDD,
            joinedAt: null,
          },
        });

        const upsertedMember = await tx.organizationMember.findFirst({
          where: {
            organizationId: membership.organizationId,
            invitedEmail: email,
          },
          select: { id: true },
        });

        await logCurriculumAudit(tx, {
          actorId: userId,
          organizationId: membership.organizationId,
          action: CurriculumAuditAction.MEMBER_INVITED,
          target: upsertedMember?.id ?? email,
          details: {
            email,
            role: entry.role,
            isIDD: entry.role === OrganizationMemberRole.STUDENT ? isIDD : undefined,
          },
        });

        const signupUrl = `${baseUrl}/auth/invite/${invite.token}`;
        emailsToSend.push({ to: invite.email, name: invite.name, signupUrl });
        inAppInvites.push({
          organizationId: membership.organizationId,
          email,
        });
        results.push({ email, status: "sent" });
      }
    });

    for (const inv of inAppInvites) {
      void notifyOrgAdminsMemberInvited({
        organizationId: inv.organizationId,
        invitedEmail: inv.email,
        actorUserId: userId,
      });
    }

    // Fire-and-forget email sends
    for (const mail of emailsToSend) {
      void sendUserInviteEmail({
        to: mail.to,
        name: mail.name,
        signupUrl: mail.signupUrl,
        expiresAt,
      }).catch((error) => {
        logger.error({ error: String(error) }, "[curriculum/manage/invite/bulk] failed to send invite");
      });
    }

    const summary = {
      sent: results.filter((r) => r.status === "sent").length,
      alreadyExists: results.filter((r) => r.status === "already_exists").length,
      forbidden: results.filter((r) => r.status === "forbidden").length,
      total: results.length,
    };

    return NextResponse.json({ data: { results, summary } }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to process bulk invites.",
      logTag: "[curriculum/manage/invite/bulk][POST]",
    });
  }
}
