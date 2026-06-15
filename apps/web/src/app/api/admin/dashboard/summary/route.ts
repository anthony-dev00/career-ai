import { NextResponse } from "next/server";

import { requireAdminContext, isOrgScoped } from "@/lib/admin/rbac";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  getContentManagerDashboard,
  getDashboardSummary,
} from "@/lib/admin/dashboard";

export async function GET() {
  try {
    // All admin roles can access the dashboard; data shape varies by role.
    const context = await requireAdminContext();

    if (context.role === "CONTENT_MANAGER") {
      const stats = await getContentManagerDashboard();
      return NextResponse.json(stats);
    }

    const orgFilter = isOrgScoped(context.role)
      ? context.assignedOrganizationIds
      : undefined;

    const stats = await getDashboardSummary(orgFilter);
    return NextResponse.json(stats);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load admin dashboard summary.",
      logTag: "[admin/dashboard/summary][GET]",
    });
  }
}
