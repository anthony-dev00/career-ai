import { NextResponse } from "next/server";
import { z } from "zod";
import { AlertStatus } from "@thorneai/db";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { generateAlerts } from "@/lib/server/usage-alerts";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.POOL_VIEW, id);

    // Lazy alert generation — create/resolve alerts on read
    await generateAlerts(id);

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status"); // ACTIVE, DISMISSED, RESOLVED

    const alerts = await prisma.usageAlert.findMany({
      where: {
        organizationId: id,
        ...(statusFilter ? { status: statusFilter as AlertStatus } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ alerts });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load alerts.",
      logTag: "[admin/organizations][id]/alerts[GET]",
    });
  }
}

const dismissSchema = z.object({
  alertId: z.string().min(1),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const context = await requireAdminPermission(PERMISSIONS.POOL_CREATE, id);

    const parsed = dismissSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const alert = await prisma.usageAlert.findFirst({
      where: {
        id: parsed.data.alertId,
        organizationId: id,
        status: "ACTIVE",
      },
    });

    if (!alert) {
      return NextResponse.json(
        { error: "Alert not found or already dismissed" },
        { status: 404 },
      );
    }

    const updated = await prisma.usageAlert.update({
      where: { id: alert.id },
      data: {
        status: "DISMISSED",
        dismissedAt: new Date(),
        dismissedBy: context.adminId,
      },
    });

    return NextResponse.json({ alert: updated });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to dismiss alert.",
      logTag: "[admin/organizations][id]/alerts[PATCH]",
    });
  }
}
