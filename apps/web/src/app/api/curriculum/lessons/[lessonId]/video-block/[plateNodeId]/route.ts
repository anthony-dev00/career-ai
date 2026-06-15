import { NextResponse } from "next/server";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const dynamic = "force-dynamic";

/**
 * Task 15 (Spec §6.5) — Replace-video override.
 *
 * Editor pastes a YouTube URL; we validate the video is embeddable and
 * has captions, then upsert a `LessonVideoBlock` row keyed by
 * (docId, plateNodeId) and stamp `pickedBy = userId`. Future extender
 * runs see `pickedBy != null` and respect the manual pick.
 *
 * Permission: ORG_ADMIN on the current organization.
 *
 * NOTE — Plate-node update is intentionally deferred (see plan doc):
 *   This route persists the `LessonVideoBlock` row only. The Plate
 *   document still holds the previous `videoId` until the next
 *   regeneration OR a client-side `editor.tf.setNodes` mutation runs.
 *   The client dialog at `ReplaceVideoDialog.tsx` performs the
 *   `setNodes` swap on success so the embed visibly updates without
 *   needing a server-side YJS mutator.
 */

const BodySchema = z.object({
  url: z.string().min(1).max(2048),
});

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_URL_REGEX =
  /(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]{11})/;

function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;
  const match = YOUTUBE_URL_REGEX.exec(trimmed);
  return match ? match[1] : null;
}

function parseIsoDuration(iso: string): number {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso);
  if (!m) return 0;
  return (
    Number.parseInt(m[1] ?? "0", 10) * 3600 +
    Number.parseInt(m[2] ?? "0", 10) * 60 +
    Number.parseInt(m[3] ?? "0", 10)
  );
}

interface YouTubeVideoDetail {
  id: string;
  contentDetails: { duration: string; caption: string };
  status: { embeddable: boolean };
  snippet: { title: string; channelTitle: string; channelId: string };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ lessonId: string; plateNodeId: string }> },
): Promise<NextResponse> {
  try {
    const { lessonId, plateNodeId } = await context.params;

    const session = await getServerSession();
    const userId = session?.user?.id ?? null;
    if (!userId) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) return access.response;
    if (!canAdministerOrg(access.membership.role)) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }
    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_body", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const videoId = extractVideoId(parsed.data.url);
    if (!videoId) {
      return NextResponse.json(
        { error: "invalid_youtube_url" },
        { status: 400 },
      );
    }

    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      logger.warn(
        { lessonId, plateNodeId },
        "[curriculum/video-block] YOUTUBE_API_KEY missing",
      );
      return NextResponse.json(
        { error: "youtube_api_unavailable" },
        { status: 503 },
      );
    }

    // `statistics` is not read by anything downstream — drop it so the
    // YouTube Data API v3 quota cost on this call drops accordingly
    // (each `part` adds to the per-call quota).
    const ytParams = new URLSearchParams({
      key: apiKey,
      part: "contentDetails,status,snippet",
      id: videoId,
    });
    // 5 s timeout so a hung YouTube response doesn't stall the route
    // handler indefinitely — admins click "save" on the video-replace
    // dialog and expect a quick yes/no, not a spinner that times out at
    // the platform's gateway level.
    let ytRes: Response;
    try {
      ytRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?${ytParams.toString()}`,
        { signal: AbortSignal.timeout(5_000) },
      );
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "TimeoutError";
      logger.error(
        { err, videoId, isTimeout },
        "[curriculum/video-block] YouTube API request failed",
      );
      return NextResponse.json(
        { error: isTimeout ? "youtube_api_timeout" : "youtube_api_failed" },
        { status: 504 },
      );
    }
    if (!ytRes.ok) {
      logger.error(
        { status: ytRes.status, videoId },
        "[curriculum/video-block] YouTube API failed",
      );
      return NextResponse.json(
        { error: "youtube_api_failed" },
        { status: 502 },
      );
    }
    const ytJson = (await ytRes.json()) as { items?: YouTubeVideoDetail[] };
    const detail = ytJson.items?.[0];
    if (!detail) {
      return NextResponse.json({ error: "video_not_found" }, { status: 404 });
    }
    if (!detail.status.embeddable) {
      return NextResponse.json(
        { error: "video_not_embeddable" },
        { status: 400 },
      );
    }
    if (detail.contentDetails.caption !== "true") {
      return NextResponse.json(
        { error: "video_lacks_captions" },
        { status: 400 },
      );
    }

    const durationSec = parseIsoDuration(detail.contentDetails.duration);

    // CurriculumLesson.docId is the lesson's MASTER doc id. LessonVideoBlock
    // is keyed on (docId, plateNodeId) so we land it against MASTER here.
    // ORG/CLASS overlay handling for the same plate node is a follow-up.
    const lesson = await prisma.curriculumLesson.findUnique({
      where: { id: lessonId },
      select: { id: true, docId: true },
    });
    if (!lesson) {
      return NextResponse.json({ error: "lesson_not_found" }, { status: 404 });
    }
    if (!lesson.docId) {
      return NextResponse.json(
        { error: "lesson_doc_not_found" },
        { status: 404 },
      );
    }

    await prisma.lessonVideoBlock.upsert({
      where: {
        docId_plateNodeId: { docId: lesson.docId, plateNodeId },
      },
      create: {
        lessonId: lesson.id,
        docId: lesson.docId,
        plateNodeId,
        videoId,
        title: detail.snippet.title,
        channelId: detail.snippet.channelId,
        channelName: detail.snippet.channelTitle,
        durationSec,
        pickedBy: userId,
        isAvailable: true,
      },
      update: {
        videoId,
        title: detail.snippet.title,
        channelId: detail.snippet.channelId,
        channelName: detail.snippet.channelTitle,
        durationSec,
        pickedBy: userId,
        isAvailable: true,
      },
    });

    logger.info(
      {
        userId,
        lessonId,
        plateNodeId,
        videoId,
        durationSec,
      },
      "[curriculum/video-block] replaced",
    );

    // Audit content edits the same way every other manage/* mutation
    // does — without this row the admin feed shows class/member events
    // but silently omits curriculum content changes.
    try {
      await logCurriculumAudit(prisma, {
        actorId: userId,
        organizationId: access.membership.organizationId,
        action: CurriculumAuditAction.VIDEO_REPLACED,
        target: lessonId,
        details: {
          lessonId,
          plateNodeId,
          videoId,
          channelId: detail.snippet.channelId,
          durationSec,
        },
      });
    } catch (auditErr) {
      // Audit failure must not break the user action; log and move on.
      logger.warn(
        { err: auditErr, lessonId, plateNodeId },
        "[curriculum/video-block] audit write failed",
      );
    }

    return NextResponse.json({
      ok: true,
      video: {
        videoId,
        title: detail.snippet.title,
        durationSec,
        // `channelId` round-trips so the client can `setNodes` it onto
        // the Plate `media_embed` node — otherwise the node keeps the
        // original AI-picked channelId while the LessonVideoBlock row
        // gets the new one (split brain across the two stores).
        channelId: detail.snippet.channelId,
        channelName: detail.snippet.channelTitle,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to replace video.",
      logTag: "[curriculum/video-block][POST]",
    });
  }
}
