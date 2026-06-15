import { NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import {
  getAdminGenerationBatch,
  recalculateBatchProgress,
} from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ batchId: string }> },
) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);
    const { batchId } = await context.params;

    await recalculateBatchProgress(batchId);
    const payload = await getAdminGenerationBatch(batchId);
    if (!payload) {
      return NextResponse.json({ error: "Batch not found" }, { status: 404 });
    }

    return NextResponse.json(payload);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load generation batch.",
      logTag: "[admin/work-simulations/generations/:id][GET]",
    });
  }
}
