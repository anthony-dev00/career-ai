import { NextResponse } from "next/server";
import { appendPlateUpdate, materializeDoc } from "@thorneai/db";
import { validatePlateTree } from "@thorneai/plate-validator";
import { z } from "zod";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  instructionContent: z.array(z.unknown()),
  summary: z.string().max(2000).optional(),
});

type Params = { params: Promise<{ docId: string; branchId: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { adminId } = await requireAdminPermission(
      PERMISSIONS.CURRICULUM_MANAGE,
    );
    const { docId, branchId } = await params;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = patchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const branch = await prisma.curriculumDocBranch.findUnique({
      where: { id: branchId },
      select: { id: true, docId: true, name: true, status: true },
    });
    if (!branch || branch.docId !== docId) {
      return NextResponse.json({ error: "branch_not_found" }, { status: 404 });
    }
    if (branch.status !== "OPEN") {
      return NextResponse.json(
        { error: `branch_${branch.status.toLowerCase()}` },
        { status: 409 },
      );
    }

    const validation = validatePlateTree(parsed.data.instructionContent);
    if (!validation.ok) {
      return NextResponse.json(
        {
          error: "Invalid Plate tree",
          details: {
            errorCount: validation.errors.length,
            errors: validation.errors.slice(0, 5),
          },
        },
        { status: 422 },
      );
    }

    const result = await appendPlateUpdate({
      docId,
      branchId,
      plate: parsed.data.instructionContent,
      kind: "HUMAN",
      authorId: adminId,
      summary:
        parsed.data.summary?.trim() || `manual edit on branch '${branch.name}'`,
    });

    const canonicalPlate = await materializeDoc(docId, { branchId });

    return NextResponse.json(
      {
        data: {
          branchId,
          instructionContent: canonicalPlate,
          updateId: result.updateId,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update branch.",
      logTag: "[admin/curriculum/docs/branches][PATCH]",
    });
  }
}
