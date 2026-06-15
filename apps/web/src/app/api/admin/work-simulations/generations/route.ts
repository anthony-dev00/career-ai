import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import {
  createAdminGenerationBatch,
  getAdminGenerationBatches,
} from "@/lib/admin/work-simulations";
import { apiErrorResponse } from "@/lib/server/api-errors";

const rowSchema = z.object({
  cluster: z.string().min(1),
  role: z.string().min(1),
  taskCount: z.coerce.number().int().min(1).max(4).default(3),
});

const requestSchema = z.object({
  organizationIds: z.array(z.string()).optional(),
  applyVisibility: z.object({
    visibilityMode: z.enum(["ALL_ORGS", "SELECTED_ORGS"]),
    organizationIds: z.array(z.string()).optional(),
  }),
  rows: z.array(rowSchema).min(1),
});

export async function GET() {
  try {
    await requireAdminPermission(PERMISSIONS.SIMULATION_VIEW);
    const items = await getAdminGenerationBatches();
    return NextResponse.json({ items });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load generation batches.",
      logTag: "[admin/work-simulations/generations][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.SIMULATION_MANAGE);
    const parsed = requestSchema.parse(await request.json());

    const batchId = await createAdminGenerationBatch({
      adminId: context.adminId,
      organizationIds: parsed.organizationIds,
      applyVisibility: parsed.applyVisibility,
      rows: parsed.rows,
    });

    return NextResponse.json({ batchId }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create generation batch.",
      logTag: "[admin/work-simulations/generations][POST]",
    });
  }
}
