import { NextResponse } from "next/server";
import { z } from "zod";
import { triggerCurriculumGenerationWorkflow } from "@/lib/curriculum/ai";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  templateSlug: z.string().min(1),
  grade: z.number().int().min(6).max(12),
  unitOrders: z.array(z.number().int().positive()).default([]),
  /** Explicit version number. Defaults to 1; bulk regen was retired in
   *  favor of per-doc branch regen (Layer 3), so this is almost always
   *  omitted in new code. */
  version: z.number().int().positive().optional(),
  familySlug: z.string().min(1),
  daysPerWeek: z.number().int().min(2).max(6),
  iddMode: z.boolean().default(false),
});

export async function POST(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    const body = await request.json();
    const parsed = requestSchema.parse(body);

    const result = await triggerCurriculumGenerationWorkflow({
      templateSlug: parsed.templateSlug,
      grade: parsed.grade,
      unitOrders: parsed.unitOrders,
      version: parsed.version,
      familySlug: parsed.familySlug,
      daysPerWeek: parsed.daysPerWeek,
      iddMode: parsed.iddMode,
    });

    return NextResponse.json(
      {
        workflowId: result.workflowId,
        runId: result.runId,
      },
      { status: 202 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request", details: error.errors },
        { status: 400 },
      );
    }

    const message =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
