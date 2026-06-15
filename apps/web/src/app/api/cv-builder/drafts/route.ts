import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { serializeCVBuilderDraft } from "@/lib/cv/builderDrafts.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cap the upsert payload to keep a single authenticated user from bloating
// the cv_builder_drafts JSONB column (or hammering it with very large docs).
// 1 MB is roughly 1000x larger than a typical CV doc, so legitimate users
// will never hit this; it just bounds abuse.
const MAX_DRAFT_BODY_BYTES = 1_000_000;

const sectionCompletionSchema = z.record(z.string(), z.number().finite());

const optionalNullableTitle = z
  .union([z.string().trim().max(200), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value === "undefined") {
      return undefined;
    }

    if (value === null) {
      return null;
    }

    return value.length > 0 ? value : null;
  });

const upsertDraftSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  templateId: z.string().trim().min(1).max(120).optional(),
  title: optionalNullableTitle,
  doc: z.unknown().optional(),
  sectionCompletion: sectionCompletionSchema.optional(),
});

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const drafts = await prisma.cVBuilderDraft.findMany({
      where: { userId: session.user.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        sessionId: true,
        templateId: true,
        title: true,
        sectionCompletion: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json(
      { data: drafts.map((draft) => serializeCVBuilderDraft(draft)) },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load CV builder drafts.",
      logTag: "[api/cv-builder/drafts][GET]",
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Reject oversize payloads up front so we don't pay for JSON parsing or
    // Prisma round-trips on bodies that will never persist. Prefer the
    // Content-Length header when present; otherwise fall back to inspecting
    // the raw text length.
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_DRAFT_BODY_BYTES) {
      return NextResponse.json(
        { error: "Draft payload exceeds size limit." },
        { status: 413 },
      );
    }

    const rawBody = await request.text().catch(() => "");
    if (rawBody.length > MAX_DRAFT_BODY_BYTES) {
      return NextResponse.json(
        { error: "Draft payload exceeds size limit." },
        { status: 413 },
      );
    }

    let body: unknown = null;
    if (rawBody.length > 0) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = null;
      }
    }

    const parsed = upsertDraftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const userId = session.user.id;
    const existing = await prisma.cVBuilderDraft.findUnique({
      where: {
        userId_sessionId: {
          userId,
          sessionId: parsed.data.sessionId,
        },
      },
      select: { id: true, templateId: true },
    });

    if (!existing && typeof parsed.data.doc === "undefined") {
      return NextResponse.json(
        { error: "Draft document is required to create a new builder draft." },
        { status: 400 },
      );
    }

    const draft = existing
      ? await prisma.cVBuilderDraft.update({
          where: { id: existing.id },
          data: {
            ...(typeof parsed.data.templateId !== "undefined" && {
              templateId: parsed.data.templateId,
            }),
            ...(typeof parsed.data.title !== "undefined" && {
              title: parsed.data.title,
            }),
            ...(typeof parsed.data.doc !== "undefined" && {
              doc: parsed.data.doc as Prisma.InputJsonValue,
            }),
            ...(typeof parsed.data.sectionCompletion !== "undefined" && {
              sectionCompletion:
                parsed.data.sectionCompletion as Prisma.InputJsonValue,
            }),
          },
        })
      : await prisma.cVBuilderDraft.create({
          data: {
            userId,
            sessionId: parsed.data.sessionId,
            templateId: parsed.data.templateId ?? "blank",
            title: parsed.data.title ?? null,
            doc: parsed.data.doc as Prisma.InputJsonValue,
            sectionCompletion:
              (parsed.data.sectionCompletion ?? {}) as Prisma.InputJsonValue,
          },
        });

    return NextResponse.json(
      { data: serializeCVBuilderDraft(draft, { includeDoc: true }) },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to save CV builder draft.",
      logTag: "[api/cv-builder/drafts][POST]",
    });
  }
}
