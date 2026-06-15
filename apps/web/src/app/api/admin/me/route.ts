import { NextRequest, NextResponse } from "next/server";

import { requireAdminContext } from "@/lib/admin/rbac";
import { updateProfileSchema } from "@/lib/admin/admins/schemas";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(_req: NextRequest) {
  try {
    const context = await requireAdminContext();
    const user = await prisma.user.findUnique({
      where: { id: context.adminId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        adminRole: true,
        status: true,
        organizationAssignments: { select: { organizationId: true } },
      },
    });
    if (!user || user.role !== "admin" || !user.adminRole) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }
    // Translate the unified User shape back into the API contract callers
    // expect: `role` is the AdminRole enum, `status` is "ACTIVE"/"DEACTIVATED"
    // — the legacy AdminStatus values that the admin UI still renders.
    return NextResponse.json({
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.adminRole,
        status: user.status === "ACTIVE" ? "ACTIVE" : "DEACTIVATED",
        assignedOrganizationIds: user.organizationAssignments.map(
          (a) => a.organizationId,
        ),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch profile.",
      logTag: "[admin/me][GET]",
    });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const context = await requireAdminContext();
    const body = await req.json().catch(() => ({}));
    const result = updateProfileSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }
    await prisma.user.update({
      where: { id: context.adminId },
      data: { name: result.data.name },
    });
    return NextResponse.json({ data: { ok: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to update profile.",
      logTag: "[admin/me][PATCH]",
    });
  }
}
