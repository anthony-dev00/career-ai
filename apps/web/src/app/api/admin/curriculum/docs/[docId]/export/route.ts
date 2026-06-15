import { NextResponse } from "next/server";

import { materializeDoc } from "@thorneai/db";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ docId: string }> },
) {
  const context = await requireAdminPermission(PERMISSIONS.CURRICULUM_VIEW);

  const { docId } = await params;
  const url = new URL(request.url);
  const versionId = url.searchParams.get("versionId") ?? undefined;

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { id: true, scope: true, targetType: true, targetId: true },
  });
  if (!doc) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let plate: unknown[];
  try {
    plate = await materializeDoc(docId, versionId ? { versionId } : {});
  } catch (err) {
    logger.error(
      { docId, versionId, err },
      "[curriculum-admin:export] materialize failed",
    );
    return NextResponse.json({ error: "materialize_failed" }, { status: 500 });
  }

  logger.info(
    { docId, versionId, operator: context.adminId },
    "[curriculum-admin:export]",
  );

  const body = JSON.stringify(
    {
      doc: {
        id: doc.id,
        scope: doc.scope,
        targetType: doc.targetType,
        targetId: doc.targetId,
      },
      versionId: versionId ?? null,
      plate,
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );

  const filename = versionId
    ? `doc-${docId}-v-${versionId}.json`
    : `doc-${docId}.json`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
