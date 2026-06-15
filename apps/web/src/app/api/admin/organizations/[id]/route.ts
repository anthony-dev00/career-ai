import { NextResponse } from "next/server";
import { z } from "zod";

import { emitAdminAuditEvent, emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { getAdminOrganizationDetail } from "@/lib/admin/organizations";
import { syncOrganizationWallet } from "@/lib/server/organizations";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  requireAdminPermission,
  hasPermission,
  PERMISSIONS,
} from "@/lib/admin/rbac";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  tokensMonthly: z.number().int().nonnegative().optional(),
  tokenStartDate: z.string().datetime().optional(),
  tokenEndDate: z.string().datetime().nullable().optional(),
  billingModel: z.enum(["INDIVIDUAL", "POOLED"]).optional(),
  poolCreditsTotal: z.number().int().nonnegative().optional(),
  overdraftPolicy: z.enum(["SOFT", "HARD"]).optional(),
  timezone: z.string().optional(),
  dailySessionLimits: z.record(z.string(), z.number().int().nonnegative()).nullable().optional(),
  maxConcurrentSessions: z.number().int().nonnegative().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.ORG_VIEW, id);
    const organization = await getAdminOrganizationDetail(id);
    if (!organization) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(organization);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load organization.",
      logTag: "[admin/organizations][id][GET]",
    });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.ORG_EDIT, id);

    const parsed = updateSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // Rate-limit fields require an additional permission
    if (
      (parsed.data.dailySessionLimits !== undefined ||
        parsed.data.maxConcurrentSessions !== undefined) &&
      !hasPermission(context.role, PERMISSIONS.POOL_SET_RATE_LIMITS)
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.name) data.name = parsed.data.name;
    if (parsed.data.tokensMonthly !== undefined) {
      data.tokensMonthly = parsed.data.tokensMonthly;
    }
    if (parsed.data.tokenStartDate) {
      data.tokenStartDate = new Date(parsed.data.tokenStartDate);
    }
    if (parsed.data.tokenEndDate !== undefined) {
      data.tokenEndDate = parsed.data.tokenEndDate
        ? new Date(parsed.data.tokenEndDate)
        : null;
    }
    if (parsed.data.billingModel !== undefined) {
      data.billingModel = parsed.data.billingModel;
    }
    if (parsed.data.timezone !== undefined) {
      data.timezone = parsed.data.timezone;
    }
    if (parsed.data.dailySessionLimits !== undefined) {
      data.dailySessionLimits = parsed.data.dailySessionLimits;
    }
    if (parsed.data.maxConcurrentSessions !== undefined) {
      data.maxConcurrentSessions = parsed.data.maxConcurrentSessions;
    }

    await prisma.organization.update({
      where: { id },
      data,
    });

    await syncOrganizationWallet(id);

    // Handle billing model switch to INDIVIDUAL — clean up pool record
    if (parsed.data.billingModel === "INDIVIDUAL") {
      await prisma.creditPool.deleteMany({ where: { organizationId: id } });
    }

    // Handle CreditPool upsert when relevant pool fields are present
    if (
      parsed.data.billingModel === "POOLED" ||
      (parsed.data.billingModel !== "INDIVIDUAL" && (
        parsed.data.poolCreditsTotal !== undefined ||
        parsed.data.overdraftPolicy !== undefined
      ))
    ) {
      const poolData: Record<string, unknown> = {};
      if (parsed.data.poolCreditsTotal !== undefined) {
        poolData.creditsTotal = parsed.data.poolCreditsTotal;
      }
      if (parsed.data.overdraftPolicy !== undefined) {
        poolData.overdraftPolicy = parsed.data.overdraftPolicy;
      }

      await prisma.creditPool.upsert({
        where: { organizationId: id },
        create: {
          organizationId: id,
          creditsTotal: parsed.data.poolCreditsTotal ?? 0,
          overdraftPolicy: parsed.data.overdraftPolicy ?? "SOFT",
        },
        update: poolData,
      });
    }

    const organization = await getAdminOrganizationDetail(id);
    if (!organization) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Dual-emit: AdminAuditLog gets TENANT_UPDATED (Thorne-staff log) and
    // OrganizationAuditLog gets TENANT_UPDATED_BY_PLATFORM (visible to the
    // org admin so they know support touched their tenant). Sharing a
    // correlationId lets the two rows be paired in cross-table forensics.
    try {
      const ipAddress = request.headers.get("x-forwarded-for") ?? null;
      const userAgent = request.headers.get("user-agent") ?? null;
      const { correlationId } = await emitAdminAuditEvent({
        event: "TENANT_UPDATED",
        organizationId: id,
        actorId: context.adminId,
        ipAddress,
        userAgent,
        metadata: { diff: parsed.data },
      });
      await emitAuditEvent({
        event: "TENANT_UPDATED_BY_PLATFORM",
        organizationId: id,
        actorId: context.adminId,
        correlationId,
        ipAddress,
        userAgent,
        metadata: { diff: parsed.data },
      });
    } catch (err) {
      logger.error(
        { error: String(err) },
        "[audit] TENANT_UPDATED dual-emit failed",
      );
    }

    return NextResponse.json(organization);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update organization.",
      logTag: "[admin/organizations][id][PATCH]",
    });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.ORG_DELETE, id);
    await prisma.organization.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete organization.",
      logTag: "[admin/organizations][id][DELETE]",
    });
  }
}
