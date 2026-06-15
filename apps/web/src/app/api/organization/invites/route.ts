import { NextResponse } from "next/server";
import { z } from "zod";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { OrganizationMemberStatus } from "@thorneai/db";

/**
 * Org-admin self-serve invite endpoint.
 *
 * Unlike the deleted /api/admin/invites POST handler (which sent an email
 * via Resend), this variant creates the UserInvite + matching INVITED
 * OrganizationMember row and returns the redeemUrl back to the caller.
 * The org admin is then responsible for sharing the URL with the
 * invitee directly — useful in dev / staging / air-gapped tenant
 * deployments where SMTP is unavailable or the admin wants to bypass
 * the queue.
 *
 * Force-scopes the organizationId to the session — body cannot influence
 * which org the invite is attached to.
 *
 * Conflict handling: if an active (non-revoked, non-redeemed, non-expired)
 * invite already exists for the same (org, email), we return 409 with the
 * existing record rather than silently rotating its token. The caller can
 * choose to revoke and re-issue, or share the existing redeemUrl.
 */

const postBodySchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).optional(),
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]),
  // Student-only flag. Quietly forced to false for non-STUDENT roles so
  // a stray `isIDD: true` on a teacher invite does not bleed into the
  // resulting OrganizationMember row.
  isIDD: z.boolean().optional(),
});

const INVITE_TTL_MS = 21 * 24 * 60 * 60 * 1000; // 21 days, matches admin path

function buildRedeemUrl(token: string): string {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    "http://localhost:3000";
  return `${baseUrl}/auth/invite/${token}`;
}

export async function POST(request: Request) {
  try {
    const { userId: createdByUserId, organizationId } = await requireOrgAdmin();

    const parsed = postBodySchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload — email and role are required." },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const name = parsed.data.name ?? email;
    const role = parsed.data.role;
    const isIDD = role === "STUDENT" ? (parsed.data.isIDD ?? false) : false;

    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
    const token = generateInviteToken();

    // Everything runs inside a single SERIALIZABLE transaction so that the
    // 409-duplicate check, the ACTIVE-member guard, and the create are
    // atomic — no race between concurrent POSTs for the same email.
    const txResult = await prisma.$transaction(
      async (tx) => {
        // 409 — active invite already exists for this (org, email).
        const existing = await tx.userInvite.findFirst({
          where: {
            email,
            organizationId,
            adminRole: null,
            redeemedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          select: { id: true, token: true, expiresAt: true },
        });
        if (existing) {
          return {
            kind: "conflict" as const,
            inviteId: existing.id,
            token: existing.token,
            expiresAt: existing.expiresAt,
          };
        }

        // Guard: if the email already belongs to an ACTIVE member, reject
        // rather than silently resetting their status to INVITED.
        const activeMember = await tx.organizationMember.findFirst({
          where: {
            organizationId,
            invitedEmail: email,
            status: OrganizationMemberStatus.ACTIVE,
          },
          select: { id: true },
        });
        if (activeMember) {
          return { kind: "already-member" as const };
        }

        // Mirror the admin path: keep OrganizationMember.role current so
        // that when the recipient redeems, the session permissions reflect
        // the role we just set.
        await tx.organizationMember.upsert({
          where: {
            organizationId_invitedEmail: {
              organizationId,
              invitedEmail: email,
            },
          },
          create: {
            organizationId,
            invitedEmail: email,
            role,
            isIDD,
            status: OrganizationMemberStatus.INVITED,
            invitedByUserId: createdByUserId,
            joinedAt: null,
          },
          update: {
            role,
            isIDD,
            status: OrganizationMemberStatus.INVITED,
            invitedByUserId: createdByUserId,
            joinedAt: null,
          },
        });

        const invite = await tx.userInvite.create({
          data: {
            email,
            name,
            organizationId,
            token,
            expiresAt,
            createdByUserId,
            isIDD,
          },
          select: { id: true, token: true, expiresAt: true, email: true },
        });
        return { kind: "created" as const, invite };
      },
      { isolationLevel: "Serializable" },
    );

    if (txResult.kind === "conflict") {
      return NextResponse.json(
        {
          error:
            "An active invite already exists for this email. Revoke it first or share the existing redeem URL.",
          inviteId: txResult.inviteId,
          redeemUrl: buildRedeemUrl(txResult.token),
          expiresAt: txResult.expiresAt.toISOString(),
        },
        { status: 409 },
      );
    }
    if (txResult.kind === "already-member") {
      return NextResponse.json(
        { error: "This email already belongs to an active member of the organization." },
        { status: 409 },
      );
    }

    const invite = txResult.invite;

    void emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId,
      actorId: createdByUserId,
      targetUserId: null,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: { role, email, isIDD: role === "STUDENT" ? isIDD : undefined },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] MEMBER_INVITED emit failed",
      ),
    );

    return NextResponse.json({
      inviteId: invite.id,
      token: invite.token,
      redeemUrl: buildRedeemUrl(invite.token),
      expiresAt: invite.expiresAt.toISOString(),
      email: invite.email,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create invite.",
      logTag: "[organization/invites][POST]",
    });
  }
}
