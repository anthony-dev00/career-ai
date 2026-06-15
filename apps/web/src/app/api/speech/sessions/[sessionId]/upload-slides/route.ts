import { NextRequest, NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { uploadSlidesToR2 } from "@/lib/r2-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SLIDE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_TYPES = new Set(["application/pdf"]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, started: true },
    });
    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (speechSession.started) {
      return NextResponse.json({ error: "Session already started" }, { status: 409 });
    }

    const formData = await request.formData();
    const slideFile = formData.get("slide_file");

    if (!slideFile || !(slideFile instanceof Blob)) {
      return NextResponse.json({ error: "slide_file is required" }, { status: 400 });
    }

    const contentType = slideFile.type;
    if (!contentType) {
      return NextResponse.json(
        { error: "Could not determine file type. Please re-select the file and try again." },
        { status: 415 },
      );
    }
    if (!ALLOWED_TYPES.has(contentType)) {
      return NextResponse.json(
        { error: "Only PDF files are supported." },
        { status: 415 },
      );
    }

    if (slideFile.size > MAX_SLIDE_BYTES) {
      return NextResponse.json(
        { error: "Slide file must be 20 MB or smaller." },
        { status: 413 },
      );
    }

    const fileBuffer = Buffer.from(await slideFile.arrayBuffer());
    const slideFileKey = await uploadSlidesToR2(fileBuffer, userId, sessionId, contentType);

    await prisma.speechCoachSession.update({
      where: { id: sessionId },
      data: {
        slideFileKey,
        presentationMode: true,
      },
    });

    return NextResponse.json({ success: true, slide_file_key: slideFileKey });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to upload slides.",
      logTag: "[api/speech/sessions/:sessionId/upload-slides][POST]",
    });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, started: true },
    });
    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (speechSession.started) {
      return NextResponse.json({ error: "Session already started" }, { status: 409 });
    }

    await prisma.speechCoachSession.update({
      where: { id: sessionId },
      data: { slideFileKey: null, presentationMode: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to remove slides.",
      logTag: "[api/speech/sessions/:sessionId/upload-slides][DELETE]",
    });
  }
}
