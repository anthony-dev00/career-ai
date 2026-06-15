import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  subscribeScoringUpdates,
} from "@/lib/simulation/scoring/bus";
import type {
  SceneScoreEvent,
  SceneScoreSnapshot,
} from "@/types/simulations/scoring";
import { ensureSessionScoreCoverage } from "@/lib/simulation/scoring";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const session = await prisma.simulationSession.findFirst({
      where: {
        id,
        userId,
      },
      select: {
        id: true,
        overallScore: true,
        tasks: {
          select: {
            id: true,
            name: true,
            description: true,
            scenes: {
              select: {
                id: true,
                title: true,
                type: true,
                scores: {
                  where: { userId },
                  orderBy: { updatedAt: "desc" },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Simulation not found" },
        { status: 404 },
      );
    }

    await ensureSessionScoreCoverage(id, userId);

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    let closeStream: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let abortHandler: ((event: Event) => void) | null = null;

        const cleanup = () => {
          if (closed) {
            return;
          }
          closed = true;
          closeStream = null;
          if (keepaliveTimer) {
            clearInterval(keepaliveTimer);
            keepaliveTimer = null;
          }
          unsubscribe?.();
          unsubscribe = null;
          if (abortHandler) {
            request.signal.removeEventListener("abort", abortHandler);
            abortHandler = null;
          }
        };

        const safeEnqueue = (chunk: Uint8Array) => {
          if (closed) {
            return false;
          }
          try {
            controller.enqueue(chunk);
            return true;
          } catch (error) {
            cleanup();
            if (
              !(error instanceof TypeError &&
                error.message.includes("Controller is already closed"))
            ) {
              logger.warn({ error: String(error) }, "[simulations/scoring] failed to enqueue stream chunk");
            }
            return false;
          }
        };

        try {
          const send = (payload: SceneScoreEvent) => {
            return safeEnqueue(
              encoder.encode(`data: ${JSON.stringify(payload)}\n\n`),
            );
          };

          abortHandler = () => {
            cleanup();
          };
          request.signal.addEventListener("abort", abortHandler, { once: true });
          closeStream = cleanup;

          if (request.signal.aborted) {
            cleanup();
            return;
          }

          session.tasks.forEach((task) => {
            task.scenes.forEach((scene) => {
              const record = scene.scores[0];
              if (!record) return;
              const scenePayload: SceneScoreSnapshot = {
                sceneId: scene.id,
                sceneType: scene.type,
                status: record.status,
                taskId: task.id,
                taskName: task.name,
                taskDescription: task.description,
                sceneTitle: scene.title,
                score: record.score,
                maxScore: record.maxScore,
                breakdown: (record.breakdown as Record<string, unknown>) ?? null,
                error: record.error,
                updatedAt: record.updatedAt.toISOString(),
                progress: record.status === "completed" ? 100 : undefined,
              };
              send({
                type: "scene-update",
                sessionId: id,
                overallScore: session.overallScore ?? null,
                scene: scenePayload,
              });
            });
          });

          const nextUnsubscribe = await subscribeScoringUpdates(id, (payload) => {
            send(payload);
          });
          if (closed) {
            nextUnsubscribe();
            return;
          }
          unsubscribe = nextUnsubscribe;
          keepaliveTimer = setInterval(() => {
            safeEnqueue(encoder.encode(": scoring-stream\n\n"));
          }, 15000);
          safeEnqueue(encoder.encode(": scoring-stream\n\n"));
        } catch (error) {
          cleanup();
          if (request.signal.aborted) {
            return;
          }
          logger.error({ error: String(error) }, "[simulations/scoring] stream error");
          try {
            controller.error(error);
          } catch (controllerError) {
            logger.warn({ error: String(controllerError) }, "[simulations/scoring] failed to report stream error");
          }
        }
      },
      cancel() {
        closeStream?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start scoring stream.",
      logTag: "[simulations/scoring]",
    });
  }
}
