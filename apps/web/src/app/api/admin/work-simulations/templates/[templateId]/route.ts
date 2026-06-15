import { NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import {
  deleteAdminReadyMadeTemplate,
  getTemplateDetail,
} from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);
    const { templateId } = await context.params;

    const template = await getTemplateDetail(templateId);
    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    return NextResponse.json({
      template: {
        id: template.id,
        cluster: template.cluster,
        role: template.role,
        variantIndex: template.variantIndex,
        version: template.version,
        name: template.name,
        description: template.description,
        goal: template.goal,
        sourceModel: template.sourceModel,
        status: template.status,
        generatedAt: template.generatedAt?.toISOString() ?? null,
        updatedAt: template.updatedAt.toISOString(),
        visibilityMode: template.visibilityMode,
        organizationAccesses: template.organizationAccesses.map((entry) => ({
          organizationId: entry.organizationId,
          organizationName: entry.organization.name,
        })),
        hasCurrentVersion: Boolean(template.currentVersion),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load template.",
      logTag: "[admin/work-simulations/templates/:id][GET]",
    });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_MANAGE);
    const { templateId } = await context.params;
    await deleteAdminReadyMadeTemplate(templateId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete template.",
      logTag: "[admin/work-simulations/templates/:id][DELETE]",
    });
  }
}
