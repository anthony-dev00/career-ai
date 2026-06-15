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

type Params = { params: Promise<{ docId: string }> };

// Mirror the cuid validation used in loadConsolidatedDoc so we short-
// circuit on obviously invalid ids without burning a DB query.
const DOC_ID_RE = /^[a-z0-9]{24,32}$/;

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { adminId } = await requireAdminPermission(
      PERMISSIONS.CURRICULUM_MANAGE,
    );
    const { docId } = await params;

    if (!DOC_ID_RE.test(docId)) {
      return NextResponse.json({ error: "doc_not_found" }, { status: 404 });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    // Validate body shape + Plate tree BEFORE touching the DB — fail fast
    // on bad clients without burning a query.
    const parsed = patchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const treeValidation = validatePlateTree(parsed.data.instructionContent);
    if (!treeValidation.ok) {
      return NextResponse.json(
        {
          error: "Invalid Plate tree",
          details: {
            errorCount: treeValidation.errors.length,
            errors: treeValidation.errors.slice(0, 5),
          },
        },
        { status: 422 },
      );
    }

    const doc = await prisma.curriculumDoc.findUnique({
      where: { id: docId },
      select: { id: true, scope: true, parentDocId: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "doc_not_found" }, { status: 404 });
    }

    // This route edits MASTER docs only. Org/Class overlays must go
    // through their respective fork-on-write endpoints
    // (`/api/curriculum/classes/[classId]/lessons/[id]`) so the layered
    // edit semantics aren't bypassed. Branched docs (parentDocId set) are
    // also rejected — they should be edited via the branch endpoint.
    if (doc.scope !== "MASTER" || doc.parentDocId) {
      return NextResponse.json(
        {
          error: "wrong_endpoint",
          message:
            "This endpoint only edits MASTER curriculum docs. Use the " +
            "class/org lesson endpoints or the branch endpoint instead.",
        },
        { status: 409 },
      );
    }

    const result = await appendPlateUpdate({
      docId,
      plate: parsed.data.instructionContent,
      kind: "HUMAN",
      authorId: adminId,
      summary: parsed.data.summary?.trim() || `manual edit on ${doc.scope}`,
    });

    const canonicalPlate = await materializeDoc(docId);

    return NextResponse.json(
      {
        data: {
          docId,
          instructionContent: canonicalPlate,
          updateId: result.updateId,
          noop: result.noop,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update doc.",
      logTag: "[admin/curriculum/docs][PATCH]",
    });
  }
}
