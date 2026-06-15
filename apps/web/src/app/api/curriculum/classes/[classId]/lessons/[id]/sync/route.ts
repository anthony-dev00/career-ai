import { NextRequest, NextResponse } from "next/server";

import { validateClassAccess } from "@/lib/curriculum/helpers";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { logger } from "@/lib/logger";
import {
  parseStateVectorFromBase64,
  parseSyncScope,
  resolveDownstreamDocId,
  resolveLessonUpstream,
  stateVectorToBase64,
  stateVectorsEqual,
  type SyncScope,
} from "@/lib/curriculum/sync-resolver";
import {
  appendPlateUpdate,
  getLatestStateVector,
  materializeDoc,
  reanchorParent,
} from "@thorneai/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string; id: string }> };

type AuthorizeResult =
  | { ok: false; err: NextResponse }
  | {
      ok: true;
      userId: string | null;
      organizationId: string | null;
      scope: SyncScope;
      classId: string;
      lessonId: string;
      lesson: {
        id: string;
        docId: string | null;
        sourceLessonId: string | null;
      };
    };

/**
 * Resolve the caller + authorize for sync/reset on a given lesson.
 * Extracted so GET (preview) and POST (apply) share the same auth +
 * scope-parsing path exactly.
 *
 * Returns a discriminated union — either `{ ok: false, err }` with
 * a ready-to-return error response, or `{ ok: true, ... }` with the
 * resolved context callers can safely destructure.
 */
async function authorize(
  req: NextRequest,
  params: { classId: string; id: string },
): Promise<AuthorizeResult> {
  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  const auth = await validateClassAccess(userId, organizationId);
  if (!auth.authorized) return { ok: false, err: auth.response };

  const { classId, id: lessonId } = params;

  const [cls, lesson] = await Promise.all([
    prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    }),
    prisma.classCurriculumLesson.findFirst({
      where: {
        id: lessonId,
        classWeek: { classUnit: { classCurriculum: { classId } } },
      },
      select: { id: true, docId: true, sourceLessonId: true },
    }),
  ]);

  if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
    return {
      ok: false,
      err: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }

  const isTeacher = cls.teacherId === userId;
  const isOrgAdmin = auth.role === "ORG_ADMIN";
  if (!isTeacher && !isOrgAdmin) {
    return {
      ok: false,
      err: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (!lesson) {
    return {
      ok: false,
      err: NextResponse.json({ error: "Lesson not found" }, { status: 404 }),
    };
  }

  // Parse scope. Default = "class". "org" requires ORG_ADMIN role.
  const rawScope = new URL(req.url).searchParams.get("scope");
  const scope = parseSyncScope(rawScope);
  if (scope === null) {
    return {
      ok: false,
      err: NextResponse.json(
        { error: "Invalid scope — must be 'class' or 'org'." },
        { status: 400 },
      ),
    };
  }
  if (scope === "org" && !isOrgAdmin) {
    return {
      ok: false,
      err: NextResponse.json(
        { error: "Org-scoped operations require ORG_ADMIN role." },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    userId: userId ?? null,
    organizationId: organizationId ?? null,
    scope,
    classId,
    lessonId,
    lesson,
  };
}

/**
 * Preview what a sync would produce, without committing.
 *
 * Returns `{ upstreamPlate, source, upstreamDocId, upstreamStateVector }`
 * so the client can render a side-by-side comparison AND pass the
 * state-vector tag back on POST for a TOCTOU drift check.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const resolved = await authorize(req, await params);
    if (!resolved.ok) return resolved.err;

    if (!resolved.lesson.sourceLessonId) {
      return NextResponse.json(
        { error: "Lesson has no master source." },
        { status: 404 },
      );
    }

    const upstream = await resolveLessonUpstream({
      scope: resolved.scope,
      sourceLessonId: resolved.lesson.sourceLessonId,
      organizationId: resolved.organizationId,
    });
    if (!upstream) {
      return NextResponse.json(
        { error: "No upstream doc available to preview." },
        { status: 404 },
      );
    }

    const [upstreamPlate, upstreamSv] = await Promise.all([
      materializeDoc(upstream.docId),
      getLatestStateVector(upstream.docId),
    ]);
    return NextResponse.json({
      ok: true,
      scope: resolved.scope,
      source: upstream.source,
      upstreamDocId: upstream.docId,
      upstreamStateVector: upstreamSv ? stateVectorToBase64(upstreamSv) : null,
      upstreamPlate,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to preview sync.",
      logTag: "[curriculum/classes/lessons/sync][GET]",
    });
  }
}

/**
 * Sync a lesson doc with its upstream parent.
 *
 * Body accepts an optional `expectedUpstream: { docId, stateVectorB64 }`
 * captured from a prior GET preview. If present, POST verifies upstream
 * hasn't drifted before applying — returns 409 `upstream_drifted` on
 * mismatch so the client can re-preview instead of silently applying a
 * newer version than the user saw.
 *
 * Tradeoff: because we store Plate-as-JSON inside Yjs (not native
 * `@platejs/yjs`), this is a wholesale replace, not a three-way merge.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const resolved = await authorize(req, await params);
    if (!resolved.ok) return resolved.err;

    if (!resolved.lesson.sourceLessonId) {
      return NextResponse.json(
        { error: "Lesson has no master source." },
        { status: 409 },
      );
    }

    // Downstream = the doc we're writing into. For scope=class it's the
    // class doc; for scope=org it's the org overlay.
    const downstreamDocId = await resolveDownstreamDocId({
      scope: resolved.scope,
      classLessonDocId: resolved.lesson.docId,
      sourceLessonId: resolved.lesson.sourceLessonId,
      organizationId: resolved.organizationId,
    });
    if (!downstreamDocId) {
      return NextResponse.json(
        {
          error:
            resolved.scope === "class"
              ? "No class edits yet — already reading upstream."
              : "No organization overlay to sync — nothing to update.",
        },
        { status: 409 },
      );
    }

    const upstream = await resolveLessonUpstream({
      scope: resolved.scope,
      sourceLessonId: resolved.lesson.sourceLessonId,
      organizationId: resolved.organizationId,
    });
    if (!upstream) {
      return NextResponse.json(
        { error: "No upstream doc to sync from." },
        { status: 404 },
      );
    }

    // Optional TOCTOU guard: caller can pass the upstream state vector
    // captured at preview time; if it no longer matches current head,
    // bail with 409 so client can re-preview.
    let expectedUpstream:
      | { docId?: string; stateVectorB64?: string }
      | undefined;
    try {
      const body = await req.json();
      expectedUpstream = body?.expectedUpstream;
    } catch {
      /* no body is fine — TOCTOU guard is opt-in */
    }
    if (expectedUpstream?.stateVectorB64) {
      if (
        expectedUpstream.docId &&
        expectedUpstream.docId !== upstream.docId
      ) {
        return NextResponse.json(
          {
            error: "upstream_drifted",
            message:
              "Upstream has changed since preview (different doc). Re-preview and retry.",
          },
          { status: 409 },
        );
      }
      const expected = parseStateVectorFromBase64(
        expectedUpstream.stateVectorB64,
      );
      if (!expected) {
        return NextResponse.json(
          { error: "Malformed expectedUpstream.stateVectorB64" },
          { status: 400 },
        );
      }
      const current = await getLatestStateVector(upstream.docId);
      if (!current || !stateVectorsEqual(expected, current)) {
        return NextResponse.json(
          {
            error: "upstream_drifted",
            message:
              "Upstream has advanced since preview. Re-preview and retry.",
          },
          { status: 409 },
        );
      }
    }

    const upstreamPlate = await materializeDoc(upstream.docId);
    const result = await appendPlateUpdate({
      docId: downstreamDocId,
      plate: upstreamPlate,
      kind: "SYSTEM",
      authorId: resolved.userId ?? undefined,
      summary: `synced from ${upstream.source}`,
    });

    // Re-anchor downstream's lineage to the upstream we just synced
    // from so future `isDocStale` checks reflect the new baseline.
    await reanchorParent({
      childDocId: downstreamDocId,
      parentDocId: upstream.docId,
    });

    logger.info(
      {
        userId: resolved.userId,
        classId: resolved.classId,
        lessonId: resolved.lessonId,
        scope: resolved.scope,
        source: upstream.source,
        downstreamDocId,
        upstreamDocId: upstream.docId,
        noop: result.noop,
      },
      "[curriculum:lesson-sync]",
    );

    return NextResponse.json({
      ok: true,
      scope: resolved.scope,
      source: upstream.source,
      plate: upstreamPlate,
      noop: result.noop,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to sync lesson.",
      logTag: "[curriculum/classes/lessons/sync][POST]",
    });
  }
}
