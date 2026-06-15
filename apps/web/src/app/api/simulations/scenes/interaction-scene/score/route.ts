import { NextResponse } from "next/server";
import { Prisma, SimulationSceneType } from "@thorneai/db";

import { logger } from "@/lib/logger";
import { redis } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import type {
  InteractionTurnScoreSnapshot,
  InteractionTurnScoringStreamEvent,
  SceneScoreSnapshot,
} from "@/types/simulations/scoring";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTERACTION_SCORING_CHANNEL_PREFIX = "simulation:interaction-turn-scoring:";

function parseJsonArray(value: Prisma.JsonValue | null | undefined) {
  if (!value || !Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === "string");
}

function parseJsonRecord(value: Prisma.JsonValue | null | undefined) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function toTurnSnapshot(row: {
  id: string;
  sceneId: string;
  userId: string;
  conversationId: string;
  turnId: string;
  sequence: number;
  status: string;
  attempts: number;
  llmScore: number | null;
  audioScore: number | null;
  finalScore: number | null;
  rationale: string | null;
  focusObjectives: Prisma.JsonValue | null;
  suggestions: Prisma.JsonValue | null;
  objectiveContext: Prisma.JsonValue | null;
  audioAnalysis: Prisma.JsonValue | null;
  error: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
}): InteractionTurnScoreSnapshot {
  return {
    id: row.id,
    sceneId: row.sceneId,
    userId: row.userId,
    conversationId: row.conversationId,
    turnId: row.turnId,
    sequence: row.sequence,
    status: row.status as InteractionTurnScoreSnapshot["status"],
    attempts: row.attempts,
    llmScore: row.llmScore,
    audioScore: row.audioScore,
    finalScore: row.finalScore,
    rationale: row.rationale,
    focusObjectives: parseJsonArray(row.focusObjectives),
    suggestions: parseJsonArray(row.suggestions),
    objectiveContext: parseJsonRecord(row.objectiveContext),
    audioAnalysis: parseJsonRecord(row.audioAnalysis),
    error: row.error,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadSnapshot(sceneId: string, userId: string) {
  const scene = await prisma.simulationScene.findFirst({
    where: {
      id: sceneId,
      type: SimulationSceneType.INTERACTION,
      task: { session: { userId } },
    },
    select: {
      id: true,
      task: { select: { sessionId: true } },
    },
  });

  if (!scene?.task) {
    return null;
  }

  const [turns, sceneScore] = await prisma.$transaction([
    prisma.interactionTurnScore.findMany({
      where: { sceneId: scene.id, userId },
      orderBy: [{ sequence: "asc" }, { updatedAt: "asc" }],
    }),
    prisma.simulationSceneScore.findUnique({
      where: {
        sceneId_userId: {
          sceneId: scene.id,
          userId,
        },
      },
      select: {
        sceneId: true,
        status: true,
        score: true,
        maxScore: true,
        breakdown: true,
        error: true,
        updatedAt: true,
      },
    }),
  ]);

  const sceneSnapshot: SceneScoreSnapshot | null = sceneScore
    ? {
        sceneId: sceneScore.sceneId,
        sceneType: SimulationSceneType.INTERACTION,
        status: sceneScore.status,
        score: sceneScore.score,
        maxScore: sceneScore.maxScore,
        breakdown: parseJsonRecord(sceneScore.breakdown),
        error: sceneScore.error,
        updatedAt: sceneScore.updatedAt.toISOString(),
      }
    : null;

  return {
    sceneId: scene.id,
    sessionId: scene.task.sessionId,
    scene: sceneSnapshot,
    turns: turns.map((turn) => toTurnSnapshot(turn)),
  };
}

function formatSSE(event: string, payload: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
}

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Interaction scoring enqueue has moved to service worker pipeline. This endpoint is read-only.",
    },
    { status: 410 },
  );
}

export async function GET(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const sceneId = url.searchParams.get("sceneId");
    if (!sceneId) {
      return NextResponse.json(
        { error: "sceneId query parameter is required." },
        { status: 400 },
      );
    }

    const snapshot = await loadSnapshot(sceneId, userId);
    if (!snapshot) {
      return NextResponse.json(
        { error: "Interaction scene not found." },
        { status: 404 },
      );
    }

    const encoder = new TextEncoder();
    const channel = `${INTERACTION_SCORING_CHANNEL_PREFIX}${sceneId}`;

    let closeStream: (() => void) | null = null;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let keepalive: ReturnType<typeof setInterval> | null = null;
        let abortHandler: ((event: Event) => void) | null = null;
        const subscriber = redis.duplicate();

        const close = () => {
          if (closed) {
            return;
          }
          closed = true;
          closeStream = null;
          if (keepalive) {
            clearInterval(keepalive);
            keepalive = null;
          }
          if (abortHandler) {
            request.signal.removeEventListener("abort", abortHandler);
            abortHandler = null;
          }
          void (subscriber as unknown as { unsubscribe: (name: string) => Promise<number> })
            .unsubscribe(channel)
            .catch(() => undefined)
            .finally(() => {
              subscriber.disconnect();
            });
        };

        const safeEnqueue = (chunk: Uint8Array) => {
          if (closed) {
            return false;
          }
          try {
            controller.enqueue(chunk);
            return true;
          } catch {
            close();
            return false;
          }
        };

        abortHandler = () => close();
        request.signal.addEventListener("abort", abortHandler, { once: true });
        closeStream = close;

        keepalive = setInterval(() => {
          safeEnqueue(encoder.encode(": keepalive\n\n"));
        }, 15000);

        safeEnqueue(
          encoder.encode(
            formatSSE("snapshot", {
              type: "snapshot",
              sceneId: snapshot.sceneId,
              sessionId: snapshot.sessionId,
              scene: snapshot.scene,
              turns: snapshot.turns,
            } satisfies InteractionTurnScoringStreamEvent),
          ),
        );

        subscriber.on("message", (channelName: string, payload: string) => {
          if (channelName !== channel) {
            return;
          }
          try {
            const event = JSON.parse(payload) as InteractionTurnScoringStreamEvent;
            if (event.sceneId !== sceneId) {
              return;
            }
            safeEnqueue(encoder.encode(formatSSE(event.type, event)));
          } catch (error) {
            logger.warn({ error: String(error) }, "[interaction-scene/score] Failed to parse SSE payload");
          }
        });

        try {
          await (subscriber as unknown as { subscribe: (name: string) => Promise<number> }).subscribe(channel);
        } catch (error) {
          close();
          controller.error(error);
        }
      },
      cancel() {
        closeStream?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start interaction turn scoring stream.",
      logTag: "[interaction-scene/score][GET]",
    });
  }
}
