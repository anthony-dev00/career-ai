import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { updateTemplateVisibility } from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

const bodySchema = z.object({
  visibilityMode: z.enum(["ALL_ORGS", "SELECTED_ORGS"]),
  organizationIds: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_MANAGE);
    const { templateId } = await context.params;
    const parsed = bodySchema.parse(await request.json());

    const updated = await updateTemplateVisibility({
      templateId,
      visibilityMode: parsed.visibilityMode,
      organizationIds: parsed.organizationIds,
    });

    return NextResponse.json({
      templateId: updated.id,
      visibilityMode: updated.visibilityMode,
      organizationAccesses: updated.organizationAccesses.map((entry) => ({
        organizationId: entry.organizationId,
        organizationName: entry.organization.name,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update template visibility.",
      logTag: "[admin/work-simulations/templates/:id/visibility][PATCH]",
    });
  }
}
