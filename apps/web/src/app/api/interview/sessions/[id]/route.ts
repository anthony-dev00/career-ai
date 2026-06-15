import { NextRequest, NextResponse } from "next/server";
import { InterviewStatus, Prisma } from "@thorneai/db";
import { z } from "zod";

import { updateInterviewSessionIdentifiers } from "@/lib/interview";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { type InterviewDynamicVariables, type InterviewMetadata } from "@/types/interview";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const params = await context.params;

    const sessionId = Array.isArray(params.id) ? params.id[0] : params.id;

    const record = await prisma.interviewSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
      include: { transcripts: { orderBy: { createdAt: "asc" } } },
    });

    if (!record) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ session: record });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load interview session.",
      logTag: "[interview/sessions][GET]",
    });
  }
}

const updateSchema = z.object({
  agentId: z.string().optional(),
  conversationId: z.string().optional(),
  status: z.nativeEnum(InterviewStatus).optional(),
  metadata: z.record(z.unknown()).optional(),
  endedAt: z.string().datetime().optional(),
  cluster: z.string().optional(),
  job_role: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
});

const toMetadata = (value: unknown): InterviewMetadata =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as InterviewMetadata) : {};

const updateSession = async (
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) => {
  try {
    const params = await context.params;
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(body ?? {});

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const sessionId = Array.isArray(params.id) ? params.id[0] : params.id;

    const record = await prisma.interviewSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
    });

    if (!record) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const existingMetadata = toMetadata(record.metadata);
    const requestMetadata = toMetadata(parsed.data.metadata);
    const mergedDynamicVariables: InterviewDynamicVariables = {
      ...existingMetadata.dynamicVariables,
      ...requestMetadata.dynamicVariables,
      cluster:
        parsed.data.cluster ??
        existingMetadata.dynamicVariables?.cluster ??
        requestMetadata.dynamicVariables?.cluster ??
        null,
      job_role:
        parsed.data.job_role ??
        existingMetadata.dynamicVariables?.job_role ??
        requestMetadata.dynamicVariables?.job_role ??
        null,
      first_name:
        parsed.data.first_name ??
        existingMetadata.dynamicVariables?.first_name ??
        requestMetadata.dynamicVariables?.first_name ??
        null,
      last_name:
        parsed.data.last_name ??
        existingMetadata.dynamicVariables?.last_name ??
        requestMetadata.dynamicVariables?.last_name ??
        null,
    };
    const updatedMetadata: InterviewMetadata = {
      ...existingMetadata,
      ...requestMetadata,
      dynamicVariables: mergedDynamicVariables,
    };
    const metadataPayload: Prisma.JsonValue =
      updatedMetadata as Prisma.JsonObject;

    const updated = await updateInterviewSessionIdentifiers(sessionId, {
      agentId: parsed.data.agentId,
      conversationId: parsed.data.conversationId,
      status: parsed.data.status,
      metadata: metadataPayload,
    });

    if (parsed.data.endedAt) {
      await prisma.interviewSession.update({
        where: { id: sessionId },
        data: { endedAt: new Date(parsed.data.endedAt) },
      });
    }

    return NextResponse.json({ session: updated });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update session.",
      logTag: "[interview/sessions][PATCH]",
    });
  }
};

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return updateSession(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return updateSession(request, context);
}
