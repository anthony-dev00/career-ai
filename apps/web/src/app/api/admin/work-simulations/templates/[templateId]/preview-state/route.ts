import { NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import {
  buildPreviewStateFromBlueprint,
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

    const blueprint = template.currentVersion?.payload ?? template.blueprint;
    const state = buildPreviewStateFromBlueprint({
      templateId,
      cluster: template.cluster,
      role: template.role,
      name: template.name,
      description: template.description,
      goal: template.goal,
      blueprint,
    });

    return NextResponse.json({ state });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load template preview state.",
      logTag: "[admin/work-simulations/templates/:id/preview-state][GET]",
    });
  }
}
