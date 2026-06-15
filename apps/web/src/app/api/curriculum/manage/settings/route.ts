import { NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

const updateSettingsSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be under 100 characters")
      .optional(),
    timezone: z
      .string()
      .min(1, "Timezone is required")
      .refine(
        (tz) => {
          try {
            Intl.DateTimeFormat(undefined, { timeZone: tz });
            return true;
          } catch {
            return false;
          }
        },
        { message: "Invalid timezone" },
      )
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.timezone !== undefined, {
    message: "At least one field (name or timezone) must be provided",
  });

export async function GET(_request: Request): Promise<NextResponse> {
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

    if (!canAdministerOrg(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const org = await prisma.organization.findUnique({
      where: { id: membership.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        billingModel: true,
        tokenStartDate: true,
        tokenEndDate: true,
        tokensMonthly: true,
        timezone: true,
        createdAt: true,
      },
    });

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const [memberCount, pendingInviteCount] = await Promise.all([
      prisma.organizationMember.count({
        where: { organizationId: membership.organizationId, status: "ACTIVE" },
      }),
      prisma.organizationMember.count({
        where: { organizationId: membership.organizationId, status: "INVITED" },
      }),
    ]);

    return NextResponse.json({
      data: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        billingModel: org.billingModel,
        tokenStartDate: org.tokenStartDate.toISOString(),
        tokenEndDate: org.tokenEndDate?.toISOString() ?? null,
        tokensMonthly: org.tokensMonthly,
        timezone: org.timezone,
        memberCount,
        pendingInviteCount,
        createdAt: org.createdAt.toISOString(),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch settings.",
      logTag: "[curriculum/manage][GET /settings]",
    });
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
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

    if (!canAdministerOrg(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const parsed = updateSettingsSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.organization.findUnique({
        where: { id: membership.organizationId },
        select: { id: true, name: true, timezone: true },
      });

      if (!current) {
        return { error: "Organization not found" };
      }

      const updateData: { name?: string; timezone?: string } = {};
      if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
      if (parsed.data.timezone !== undefined) updateData.timezone = parsed.data.timezone;

      const updated = await tx.organization.update({
        where: { id: membership.organizationId },
        data: updateData,
        select: { id: true, name: true, timezone: true },
      });

      if (parsed.data.name !== undefined) {
        await logCurriculumAudit(tx, {
          actorId: userId,
          organizationId: membership.organizationId,
          action: CurriculumAuditAction.ORG_NAME_UPDATED,
          target: membership.organizationId,
          details: { previousName: current.name, newName: parsed.data.name },
        });
      }

      if (parsed.data.timezone !== undefined) {
        await logCurriculumAudit(tx, {
          actorId: userId,
          organizationId: membership.organizationId,
          action: CurriculumAuditAction.ORG_TIMEZONE_UPDATED,
          target: membership.organizationId,
          details: { previousTimezone: current.timezone, newTimezone: parsed.data.timezone },
        });
      }

      return { data: updated };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 404 });
    }

    return NextResponse.json({ data: result.data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update settings.",
      logTag: "[curriculum/manage][PATCH /settings]",
    });
  }
}
