import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

const renewSchema = z.object({
  creditsTotal: z.number().int().positive(),
  tokenStartDate: z.string().datetime(),
  tokenEndDate: z.string().datetime(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_CREATE, id);

    const parsed = renewSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const pool = await prisma.creditPool.findUnique({
      where: { organizationId: id },
      select: {
        id: true,
        creditsTotal: true,
        creditsUsed: true,
        bonusCredits: true,
        overdraftPolicy: true,
      },
    });

    if (!pool) {
      return NextResponse.json(
        { error: "Pool not found for this organization" },
        { status: 404 },
      );
    }

    const org = await prisma.organization.findUnique({
      where: { id },
      select: { tokenStartDate: true, tokenEndDate: true },
    });

    // Execute renewal in a transaction
    const [updatedPool] = await prisma.$transaction([
      // 1. Reset pool counters with new creditsTotal
      prisma.creditPool.update({
        where: { id: pool.id },
        data: {
          creditsTotal: parsed.data.creditsTotal,
          creditsUsed: 0,
          bonusCredits: 0,
        },
      }),
      // 2. Update org contract dates
      prisma.organization.update({
        where: { id },
        data: {
          tokenStartDate: new Date(parsed.data.tokenStartDate),
          tokenEndDate: new Date(parsed.data.tokenEndDate),
        },
      }),
      // 3. Resolve all ACTIVE alerts
      prisma.usageAlert.updateMany({
        where: {
          organizationId: id,
          status: "ACTIVE",
        },
        data: {
          status: "RESOLVED",
          resolvedAt: new Date(),
        },
      }),
    ]);

    await emitAuditEvent({
      event: "CONTRACT_RENEWED",
      organizationId: id,
      actorId: context.adminId,
      metadata: {
        previousPool: {
          creditsTotal: pool.creditsTotal,
          creditsUsed: pool.creditsUsed,
          bonusCredits: pool.bonusCredits,
        },
        previousContract: {
          tokenStartDate: org?.tokenStartDate?.toISOString() ?? null,
          tokenEndDate: org?.tokenEndDate?.toISOString() ?? null,
        },
        newContract: {
          creditsTotal: parsed.data.creditsTotal,
          tokenStartDate: parsed.data.tokenStartDate,
          tokenEndDate: parsed.data.tokenEndDate,
        },
      },
      crossPostToAdmin: true,
    });

    return NextResponse.json({
      pool: updatedPool,
      message: "Contract renewed successfully.",
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to renew contract.",
      logTag: "[admin/organizations][id]/pool/renew[POST]",
    });
  }
}
