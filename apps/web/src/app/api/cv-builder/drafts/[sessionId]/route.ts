import { NextRequest, NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { serializeCVBuilderDraft } from "@/lib/cv/builderDrafts.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ sessionId: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await params;
    const draft = await prisma.cVBuilderDraft.findUnique({
      where: {
        userId_sessionId: {
          userId: session.user.id,
          sessionId,
        },
      },
    });

    if (!draft) {
      return NextResponse.json({ error: "CV builder draft not found" }, { status: 404 });
    }

    return NextResponse.json(
      { data: serializeCVBuilderDraft(draft, { includeDoc: true }) },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load CV builder draft.",
      logTag: "[api/cv-builder/drafts/[sessionId]][GET]",
    });
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await params;
    const existing = await prisma.cVBuilderDraft.findUnique({
      where: {
        userId_sessionId: {
          userId: session.user.id,
          sessionId,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "CV builder draft not found" }, { status: 404 });
    }

    await prisma.cVBuilderDraft.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ data: { sessionId } }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete CV builder draft.",
      logTag: "[api/cv-builder/drafts/[sessionId]][DELETE]",
    });
  }
}
