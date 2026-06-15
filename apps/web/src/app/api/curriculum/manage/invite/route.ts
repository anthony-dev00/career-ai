import { OrganizationMemberRole, OrganizationMemberStatus } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { sendUserInviteEmail } from "@/lib/resend";
import {
  canInviteCurriculumRole,
} from "@/lib/curriculum/permissions";
import { getOrgVerifiedSsoDomains } from "@/lib/sso/domain-check";
import { getUser } from "@/utils/auth";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(OrganizationMemberRole),
  name: z.string().trim().max(100).optional(),
  // Student-only flag. Quietly ignored when role !== STUDENT so the form
  // can keep the field present without conditionally branching its body.
  isIDD: z.boolean().optional(),
});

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

    const parsed = inviteSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    if (!canInviteCurriculumRole(membership.role, parsed.data.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const verifiedDomains = await getOrgVerifiedSsoDomains(membership.organizationId);
    if (verifiedDomains.length > 0) {
      const emailDomain = email.split("@")[1]?.toLowerCase() ?? "";
      if (!verifiedDomains.includes(emailDomain)) {
        return NextResponse.json(
          { error: "Email domain is not permitted by this organization's SSO policy." },
          { status: 400 },
        );
      }
    }

    const expiresAt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true },
    });
    if (existingUser?.id) {
      const existingMember = await prisma.organizationMember.findFirst({
        where: {
          organizationId: membership.organizationId,
          userId: existingUser.id,
        },
        select: { id: true },
      });

      if (existingMember) {
        return NextResponse.json(
          { error: "User is already a member of this organization" },
          { status: 409 },
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingInvitedMember = await tx.organizationMember.findFirst({
        where: {
          organizationId: membership.organizationId,
          invitedEmail: email,
          OR: [
            { userId: { not: null } },
            { status: OrganizationMemberStatus.ACTIVE },
          ],
        },
        select: { id: true },
      });

      if (existingInvitedMember) {
        return {
          conflict: NextResponse.json(
            { error: "User is already a member of this organization" },
            { status: 409 },
          ),
        } as const;
      }

      const activeInvite = await tx.userInvite.findFirst({
        where: {
          email,
          organizationId: membership.organizationId,
          revokedAt: null,
          redeemedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: {
          id: true,
        },
      });
      const inviteName =
        parsed.data.name?.trim() ||
        existingUser?.name?.trim() ||
        email.split("@")[0] ||
        email;
      const isIDD =
        parsed.data.role === OrganizationMemberRole.STUDENT
          ? (parsed.data.isIDD ?? false)
          : false;
      const invite = activeInvite
        ? await tx.userInvite.update({
            where: { id: activeInvite.id },
            data: {
              token: generateInviteToken(),
              expiresAt,
              name: inviteName,
              isIDD,
            },
            select: {
              id: true,
              token: true,
              email: true,
              name: true,
            },
          })
        : await tx.userInvite.create({
            data: {
              token: generateInviteToken(),
              email,
              name: inviteName,
              organizationId: membership.organizationId,
              expiresAt,
              isIDD,
            },
            select: {
              id: true,
              token: true,
              email: true,
              name: true,
            },
          });

      const member = await tx.organizationMember.upsert({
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
          role: parsed.data.role,
          isIDD,
          joinedAt: null,
        },
        update: {
          status: OrganizationMemberStatus.INVITED,
          role: parsed.data.role,
          isIDD,
          joinedAt: null,
        },
        select: {
          id: true,
          role: true,
          status: true,
        },
      });

      await logCurriculumAudit(tx, {
        actorId: userId,
        organizationId: membership.organizationId,
        action: CurriculumAuditAction.MEMBER_INVITED,
        target: member.id,
        details: { email, role: parsed.data.role, isIDD, isResend: !!activeInvite },
      });

      return { invite, member } as const;
    });

    if ("conflict" in result && result.conflict !== undefined) {
      return result.conflict;
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";
    const signupUrl = `${baseUrl}/auth/invite/${result.invite.token}`;

    void sendUserInviteEmail({
      to: result.invite.email,
      name: result.invite.name,
      signupUrl,
      expiresAt,
    }).catch((error) => {
      logger.error({ error: String(error) }, "[curriculum/manage] failed to send invite");
    });

    return NextResponse.json(
      {
        data: {
          id: result.member.id,
          email: result.invite.email,
          role: result.member.role,
          status: result.member.status,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create invite.",
      logTag: "[curriculum/manage][POST /invite]",
    });
  }
}
