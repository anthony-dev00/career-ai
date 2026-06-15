/**
 * Unified bulk-invite endpoint shared across the three portals.
 *
 *   POST /api/invites/bulk    — multipart/form-data: file + role + (organizationId)
 *
 * Actor resolution:
 *   - Platform admin (Thorne staff)  → may target any organization, any role
 *     (STUDENT / TEACHER / ORG_ADMIN). Audit cross-posts to AdminAuditLog.
 *   - Org admin                       → forced to their session's org;
 *                                       may invite STUDENT, TEACHER, ORG_ADMIN.
 *   - Teacher (curriculum manage)     → forced to their session's org;
 *                                       may invite STUDENT only.
 *
 * The IDD column is parsed from the file but only persisted when the role
 * is STUDENT — the upload templates for TEACHER/ORG_ADMIN don't include
 * the column at all, so this is just a defense-in-depth strip.
 *
 * Per-row outcomes are returned so the UI can surface a "3 sent, 1 skipped,
 * 1 failed" summary table without a follow-up fetch.
 */
import { OrganizationMemberRole, OrganizationMemberStatus } from "@thorneai/db";
import { parse as csvParse } from "csv-parse/sync";
import { NextResponse } from "next/server";
import { read as xlsxRead, utils as xlsxUtils } from "xlsx";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { getServerSession } from "@/lib/auth/server";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { generateInviteToken } from "@/lib/crypto";
import {
  INVITE_TEMPLATES,
  parseInviteRows,
  type InviteRole,
  type ParsedInviteRow,
} from "@/lib/invites/template";
import { logger } from "@/lib/logger";
import { notifyOrgAdminsMemberInvited } from "@/lib/notifications/service";
import { prisma } from "@/lib/prisma";
import { sendUserInviteEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getOrgVerifiedSsoDomains } from "@/lib/sso/domain-check";

const INVITE_TTL_MS = 21 * 24 * 60 * 60 * 1000; // 21 days, matches existing paths
const MAX_ROWS = 500; // cap prevents OOM and audit-spam from a runaway upload

const formSchema = z.object({
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]),
  organizationId: z.string().min(1).optional(),
});

type ActorContext = {
  actorId: string;
  organizationId: string;
  /// True for Thorne platform staff. Drives audit cross-post behavior so
  /// org admins see "Thorne support invited X" rather than a regular member
  /// invite, and the platform team has its own AdminAuditLog trail.
  isPlatformAdmin: boolean;
  /// Roles this actor is allowed to invite. Computed once at the top so
  /// we reject the entire request if the role is out of scope rather than
  /// returning per-row "forbidden" entries for every row in the upload.
  allowedRoles: ReadonlySet<InviteRole>;
  /// Whether this actor may mutate an EXISTING student's `isIDD` flag.
  /// Mirrors the gate on PATCH /members/:id/idd — IDD is an
  /// accommodations-tier attribute, so only ORG_ADMIN and platform staff
  /// may change it on someone who's already a member. Teachers may
  /// invite students (and set IDD on the new invite) but cannot
  /// silently flip the flag on people they don't otherwise control.
  canMutateExistingIdd: boolean;
};

/**
 * Resolve the actor in priority order:
 *   1. Platform admin (any non-null `adminRole` with ORG_EDIT permission)
 *   2. Org admin (active ORG_ADMIN OrganizationMember)
 *   3. Teacher (active TEACHER OrganizationMember in current org)
 *
 * We don't fall through silently — if the caller is signed in but doesn't
 * fit any of the three buckets, return null so the route returns 403.
 */
async function resolveActor(
  requestedOrgId: string | undefined,
): Promise<ActorContext | { error: NextResponse }> {
  const session = await getServerSession("any");
  if (!session?.user?.id) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (session.user.isAdmin === true) {
    if (!requestedOrgId) {
      return {
        error: NextResponse.json(
          { error: "organizationId is required for platform admin invites." },
          { status: 400 },
        ),
      };
    }
    // Reuses the same gate that lets platform staff bootstrap an ORG_ADMIN —
    // org-scoped admins are clamped to their assigned organizations inside
    // requireAdminPermission's second arg.
    const ctx = await requireAdminPermission(
      PERMISSIONS.ORG_EDIT,
      requestedOrgId,
    );
    return {
      actorId: ctx.adminId,
      organizationId: requestedOrgId,
      isPlatformAdmin: true,
      allowedRoles: new Set<InviteRole>(["STUDENT", "TEACHER", "ORG_ADMIN"]),
      canMutateExistingIdd: true,
    };
  }

  // Try org-admin self-serve next.
  try {
    const orgAdmin = await requireOrgAdmin();
    return {
      actorId: orgAdmin.userId,
      organizationId: orgAdmin.organizationId,
      isPlatformAdmin: false,
      allowedRoles: new Set<InviteRole>(["STUDENT", "TEACHER", "ORG_ADMIN"]),
      canMutateExistingIdd: true,
    };
  } catch (err) {
    if (!(err instanceof OrgAdminRequiredError)) throw err;
  }

  // Fall back to teacher (active TEACHER in current org).
  const orgId = session.user.organizationId;
  if (!orgId) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  const teacherMember = await prisma.organizationMember.findFirst({
    where: {
      organizationId: orgId,
      userId: session.user.id,
      status: OrganizationMemberStatus.ACTIVE,
      role: OrganizationMemberRole.TEACHER,
      suspended: false,
    },
    select: { id: true },
  });
  if (!teacherMember) {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return {
    actorId: session.user.id,
    organizationId: orgId,
    isPlatformAdmin: false,
    allowedRoles: new Set<InviteRole>(["STUDENT"]),
    // Teachers may invite a student (creating the IDD value at invite
    // time) but must NOT silently overwrite the IDD flag on someone who
    // is already a member — that path is gated to ORG_ADMIN by the
    // dedicated PATCH /members/:id/idd endpoint.
    canMutateExistingIdd: false,
  };
}

async function readUploadedTable(
  file: File,
): Promise<{ table: unknown[][]; error?: string }> {
  const buf = Buffer.from(await file.arrayBuffer());
  const lowerName = file.name.toLowerCase();
  const isXlsx =
    lowerName.endsWith(".xlsx") ||
    lowerName.endsWith(".xls") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  try {
    if (isXlsx) {
      const wb = xlsxRead(buf, { type: "buffer" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) return { table: [], error: "Workbook has no sheets" };
      const sheet = wb.Sheets[sheetName];
      if (!sheet) return { table: [], error: "Workbook sheet is empty" };
      const aoa = xlsxUtils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        blankrows: false,
        defval: "",
      });
      return { table: aoa as unknown[][] };
    }
    const text = buf.toString("utf-8").replace(/^﻿/, ""); // strip BOM
    const aoa = csvParse(text, {
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as unknown[][];
    return { table: aoa };
  } catch (e) {
    return { table: [], error: `Could not parse file: ${(e as Error).message}` };
  }
}

type RowOutcome = {
  rowNumber: number;
  email: string;
  status: "sent" | "already_member" | "skipped_invalid" | "forbidden_domain" | "error";
  message?: string;
};

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Expected multipart/form-data with `file` and `role`." },
        { status: 400 },
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file." }, { status: 400 });
    }
    const fields = formSchema.safeParse({
      role: form.get("role") ?? undefined,
      organizationId: form.get("organizationId") ?? undefined,
    });
    if (!fields.success) {
      return NextResponse.json(
        { error: "Invalid form fields.", details: fields.error.flatten() },
        { status: 400 },
      );
    }

    const role: InviteRole = fields.data.role;
    const actor = await resolveActor(fields.data.organizationId);
    if ("error" in actor) return actor.error;

    if (!actor.allowedRoles.has(role)) {
      return NextResponse.json(
        { error: `You don't have permission to invite ${role.toLowerCase()}s.` },
        { status: 403 },
      );
    }

    // Org admins / teachers may not target a different org — force-scope to
    // the actor's session org. Platform admin's targetOrg is already locked
    // in `resolveActor`.
    const targetOrgId = actor.organizationId;

    const { table, error: parseError } = await readUploadedTable(file);
    if (parseError) {
      return NextResponse.json({ error: parseError }, { status: 400 });
    }
    const template = INVITE_TEMPLATES[role];
    const { rows, errors } = parseInviteRows(template, table);
    if (errors.length > 0 && rows.length === 0) {
      return NextResponse.json(
        {
          error: errors[0]?.message ?? "Could not parse file",
          rowErrors: errors,
        },
        { status: 400 },
      );
    }
    if (rows.length > MAX_ROWS) {
      return NextResponse.json(
        { error: `Too many rows (${rows.length}). Max ${MAX_ROWS} per upload.` },
        { status: 400 },
      );
    }

    const verifiedSsoDomains = await getOrgVerifiedSsoDomains(targetOrgId);
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    const outcomes: RowOutcome[] = errors.map((e) => ({
      rowNumber: e.rowNumber,
      email: "",
      status: "skipped_invalid",
      message: e.message,
    }));
    const auditQueue: { row: ParsedInviteRow; memberId: string; isResend: boolean }[] = [];
    // Separate audit channel for IDD flips on EXISTING active members. We
    // don't queue these as MEMBER_INVITED (no invite is sent) — they get
    // their own MEMBER_IDD_CHANGED entry, mirroring PATCH /members/:id/idd.
    const iddAuditQueue: {
      memberId: string;
      email: string;
      previous: boolean;
      next: boolean;
    }[] = [];
    const emailQueue: { to: string; name: string; signupUrl: string }[] = [];
    const inAppQueue: { email: string }[] = [];

    // One transaction over the whole batch. Per-row failure is captured into
    // `outcomes` rather than aborting the txn — the UI shows partial success.
    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (verifiedSsoDomains.length > 0) {
          const domain = row.email.split("@")[1]?.toLowerCase() ?? "";
          if (!verifiedSsoDomains.includes(domain)) {
            outcomes.push({
              rowNumber: row.rowNumber,
              email: row.email,
              status: "forbidden_domain",
              message: "Email domain not permitted by SSO policy",
            });
            continue;
          }
        }

        // Existing ACTIVE member of THIS org → skip but, for STUDENT, still
        // flip isIDD to match the upload (per user spec: "skip / update isIDD").
        const existingActive = await tx.organizationMember.findFirst({
          where: {
            organizationId: targetOrgId,
            status: OrganizationMemberStatus.ACTIVE,
            OR: [
              { invitedEmail: row.email },
              { user: { email: row.email } },
            ],
          },
          select: { id: true, role: true, isIDD: true, userId: true },
        });
        if (existingActive) {
          // Three branches:
          //   (a) flag matches or row isn't a student → silent skip
          //   (b) flag differs AND actor may mutate IDD → flip + audit
          //   (c) flag differs but actor is a teacher → skip WITHOUT
          //       mutating; surface in the row outcome so the caller
          //       knows the upload didn't take effect on this row.
          //
          // Gate (b)/(c) mirrors PATCH /members/:id/idd which restricts
          // IDD mutations to ORG_ADMIN + platform staff (IDD is an
          // accommodations-tier attribute).
          const wantsIddChange =
            role === "STUDENT" &&
            existingActive.role === "STUDENT" &&
            existingActive.isIDD !== row.isIDD;

          let message = "Already a member";
          if (wantsIddChange) {
            if (actor.canMutateExistingIdd) {
              await tx.organizationMember.update({
                where: { id: existingActive.id },
                data: { isIDD: row.isIDD },
              });
              // Force re-sign so the JWT picks up the new claim.
              if (existingActive.userId) {
                await tx.session.deleteMany({
                  where: { userId: existingActive.userId },
                });
              }
              iddAuditQueue.push({
                memberId: existingActive.id,
                email: row.email,
                previous: existingActive.isIDD,
                next: row.isIDD,
              });
              message = "Already a member — IDD flag updated";
            } else {
              message =
                "Already a member — IDD change skipped (requires org admin)";
            }
          }

          outcomes.push({
            rowNumber: row.rowNumber,
            email: row.email,
            status: "already_member",
            message,
          });
          continue;
        }

        const activeInvite = await tx.userInvite.findFirst({
          where: {
            email: row.email,
            organizationId: targetOrgId,
            revokedAt: null,
            redeemedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        });

        const inviteName = row.name ?? row.email.split("@")[0] ?? row.email;
        const isStudent = role === "STUDENT";
        const isIDD = isStudent ? row.isIDD : false;
        const token = generateInviteToken();

        const invite = activeInvite
          ? await tx.userInvite.update({
              where: { id: activeInvite.id },
              data: { token, expiresAt, name: inviteName, isIDD },
              select: { token: true, email: true, name: true },
            })
          : await tx.userInvite.create({
              data: {
                token,
                email: row.email,
                name: inviteName,
                organizationId: targetOrgId,
                createdByUserId: actor.actorId,
                expiresAt,
                isIDD,
              },
              select: { token: true, email: true, name: true },
            });

        const member = await tx.organizationMember.upsert({
          where: {
            organizationId_invitedEmail: {
              organizationId: targetOrgId,
              invitedEmail: row.email,
            },
          },
          create: {
            organizationId: targetOrgId,
            invitedEmail: row.email,
            status: OrganizationMemberStatus.INVITED,
            role,
            isIDD,
            invitedByUserId: actor.actorId,
            joinedAt: null,
          },
          update: {
            status: OrganizationMemberStatus.INVITED,
            role,
            isIDD,
            invitedByUserId: actor.actorId,
            joinedAt: null,
          },
          select: { id: true },
        });

        const signupUrl = `${baseUrl}/auth/invite/${invite.token}`;
        emailQueue.push({ to: invite.email, name: invite.name, signupUrl });
        inAppQueue.push({ email: row.email });
        auditQueue.push({ row, memberId: member.id, isResend: !!activeInvite });

        outcomes.push({
          rowNumber: row.rowNumber,
          email: row.email,
          status: "sent",
        });
      }
    });

    // Audit emission stays outside the txn — emitAuditEvent runs its own
    // sub-transaction for the cross-post case and we don't want to nest.
    for (const entry of auditQueue) {
      try {
        await emitAuditEvent({
          event: "MEMBER_INVITED",
          organizationId: targetOrgId,
          actorId: actor.actorId,
          targetUserId: null,
          ipAddress: request.headers.get("x-forwarded-for") ?? null,
          userAgent: request.headers.get("user-agent") ?? null,
          metadata: {
            email: entry.row.email,
            role,
            isIDD: role === "STUDENT" ? entry.row.isIDD : undefined,
            isResend: entry.isResend,
            invitedByPlatform: actor.isPlatformAdmin,
            bulk: true,
          },
          crossPostToAdmin: actor.isPlatformAdmin,
        });
      } catch (err) {
        logger.error(
          { err: String(err), email: entry.row.email },
          "[invites/bulk] audit emit failed",
        );
      }
    }

    // Emit MEMBER_IDD_CHANGED for every IDD flip on an existing student.
    // Mirrors PATCH /members/:id/idd — bulk-upload IDD changes affect
    // accommodations and must leave the same audit trail. Cross-posts to
    // AdminAuditLog when a platform admin made the change.
    for (const entry of iddAuditQueue) {
      try {
        await emitAuditEvent({
          event: "MEMBER_IDD_CHANGED",
          organizationId: targetOrgId,
          actorId: actor.actorId,
          targetUserId: null,
          ipAddress: request.headers.get("x-forwarded-for") ?? null,
          userAgent: request.headers.get("user-agent") ?? null,
          metadata: {
            email: entry.email,
            previous: entry.previous,
            isIDD: entry.next,
            invitedByPlatform: actor.isPlatformAdmin,
            bulk: true,
          },
          crossPostToAdmin: actor.isPlatformAdmin,
        });
      } catch (err) {
        logger.error(
          { err: String(err), email: entry.email },
          "[invites/bulk] IDD audit emit failed",
        );
      }
    }

    for (const inv of inAppQueue) {
      void notifyOrgAdminsMemberInvited({
        organizationId: targetOrgId,
        invitedEmail: inv.email,
        actorUserId: actor.actorId,
      });
    }
    for (const mail of emailQueue) {
      void sendUserInviteEmail({
        to: mail.to,
        name: mail.name,
        signupUrl: mail.signupUrl,
        expiresAt,
      }).catch((err) =>
        logger.error(
          { err: String(err) },
          "[invites/bulk] failed to send invite",
        ),
      );
    }

    const summary = {
      sent: outcomes.filter((o) => o.status === "sent").length,
      alreadyMember: outcomes.filter((o) => o.status === "already_member").length,
      skipped: outcomes.filter((o) => o.status === "skipped_invalid").length,
      forbiddenDomain: outcomes.filter((o) => o.status === "forbidden_domain").length,
      errored: outcomes.filter((o) => o.status === "error").length,
      total: outcomes.length,
    };

    return NextResponse.json({ data: { results: outcomes, summary } }, {
      status: 201,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to process bulk invites.",
      logTag: "[invites/bulk][POST]",
    });
  }
}
