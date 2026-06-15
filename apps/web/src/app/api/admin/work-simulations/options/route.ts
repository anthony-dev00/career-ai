import { NextRequest, NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { getAdminWorkSimulationOptions } from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(request: NextRequest) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);

    const clusters = request.nextUrl.searchParams.getAll("clusters[]");
    const payload = await getAdminWorkSimulationOptions({
      clusters: clusters.length ? clusters : undefined,
    });

    return NextResponse.json(payload);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load work simulation options.",
      logTag: "[admin/work-simulations/options][GET]",
    });
  }
}
