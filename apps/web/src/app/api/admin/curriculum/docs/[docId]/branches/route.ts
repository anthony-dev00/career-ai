import { NextResponse } from "next/server";
import { Prisma, createBranch } from "@thorneai/db";
import { z } from "zod";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createBranchSchema = z.object({
  versionId: z.string().min(1),
});

function sanitizeBranchToken(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return cleaned || "version";
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function branchTimestamp(date: Date): string {
  return [
    date.getUTCFullYear(),
    pad2(date.getUTCMonth() + 1),
    pad2(date.getUTCDate()),
  ].join("") + `-${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}`;
}

type Params = { params: Promise<{ docId: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const { adminId } = await requireAdminPermission(
      PERMISSIONS.CURRICULUM_MANAGE,
    );
    const { docId } = await params;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = createBranchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const doc = await prisma.curriculumDoc.findUnique({
      where: { id: docId },
      select: { id: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "doc_not_found" }, { status: 404 });
    }

    const version = await prisma.curriculumDocVersion.findUnique({
      where: { id: parsed.data.versionId },
      select: { id: true, docId: true, name: true, branchId: true },
    });
    if (!version || version.docId !== docId) {
      return NextResponse.json({ error: "version_not_found" }, { status: 404 });
    }

    const baseName = `${sanitizeBranchToken(version.name)}-edit-${branchTimestamp(new Date())}`;

    for (let attempt = 0; attempt < 5; attempt++) {
      const branchName = attempt === 0 ? baseName : `${baseName}-${attempt + 1}`;

      try {
        const branch = await createBranch({
          docId,
          name: branchName,
          parentBranchId: version.branchId ?? undefined,
          forkedAtVersion: version.id,
        });

        logger.info(
          {
            docId,
            versionId: version.id,
            versionName: version.name,
            branchId: branch.id,
            branchName,
            adminId,
          },
          "[curriculum-admin:version-edit-branch-start]",
        );

        return NextResponse.json(
          {
            data: {
              branchId: branch.id,
              branchName: branch.name,
              editorPath: `/admin/curriculum/docs/${docId}/branches/${branch.id}`,
            },
          },
          { status: 201 },
        );
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          continue;
        }
        throw err;
      }
    }

    logger.warn(
      { docId, versionId: version.id, adminId },
      "[curriculum-admin:version-edit-branch-start] retry budget exhausted",
    );
    return NextResponse.json(
      { error: "branch_name_conflict_retry_exhausted" },
      { status: 409 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create version edit branch.",
      logTag: "[admin/curriculum/docs/branches][POST]",
    });
  }
}
