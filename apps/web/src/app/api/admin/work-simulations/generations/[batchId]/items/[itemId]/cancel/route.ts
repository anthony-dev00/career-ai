import { NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { cancelAdminGenerationItem } from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function POST(
  _request: Request,
  context: { params: Promise<{ batchId: string; itemId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_MANAGE);
    const { batchId, itemId } = await context.params;

    const payload = await cancelAdminGenerationItem({ batchId, itemId });
    return NextResponse.json(payload);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to cancel generation item.",
      logTag:
        "[admin/work-simulations/generations/:batchId/items/:itemId/cancel][POST]",
    });
  }
}
