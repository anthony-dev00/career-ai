import { NextRequest, NextResponse } from "next/server";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getAdminWorkSimulationCatalog } from "@/lib/admin/work-simulations";

export async function GET(request: NextRequest) {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);

    const searchParams = request.nextUrl.searchParams;
    const visibilityMode = searchParams.get("visibilityMode");

    const result = await getAdminWorkSimulationCatalog({
      search: searchParams.get("search") ?? undefined,
      clusters: searchParams.getAll("clusters[]"),
      roles: searchParams.getAll("roles[]"),
      organizationIds: searchParams.getAll("organizationIds[]"),
      visibilityMode:
        visibilityMode === "ALL_ORGS" || visibilityMode === "SELECTED_ORGS"
          ? visibilityMode
          : "ALL",
      page: Number(searchParams.get("page") ?? "1"),
      pageSize: Number(searchParams.get("pageSize") ?? "20"),
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load work simulation catalog.",
      logTag: "[admin/work-simulations/catalog][GET]",
    });
  }
}
