import { NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { getAdminActiveGenerationBatches } from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET() {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);
    const items = await getAdminActiveGenerationBatches();
    return NextResponse.json({ items }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load active generation batches.",
      logTag: "[admin/work-simulations/generations/active][GET]",
    });
  }
}
