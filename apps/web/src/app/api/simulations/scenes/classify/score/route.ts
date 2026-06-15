import { NextResponse } from "next/server";

import { SimulationSceneScoreStatus } from "@thorneai/db";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { emitScoringUpdate } from "@/lib/simulation/scoring/bus";
import {
  SceneScoringError,
  recomputeOverallScore,
} from "@/lib/simulation/scoring";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";

interface ScoreRequestPayload {
  sceneId?: unknown;
}

export async function PUT(request: Request) {
  const { userId } = await getUser();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await request
    .json()
    .catch(() => ({}))) as ScoreRequestPayload;
  const sceneId = typeof payload.sceneId === "string" ? payload.sceneId : null;

  if (!sceneId) {
    return NextResponse.json({ error: "sceneId is required" }, { status: 400 });
  }

  const scene = await prisma.simulationScene.findFirst({
    where: {
      id: sceneId,
      type: "CLASSIFY",
      task: {
        session: {
          userId,
        },
      },
    },
    select: {
      id: true,
      type: true,
      task: { select: { sessionId: true } },
      classify: {
        include: {
          items: {
            include: {
              correctBin: {
                select: { externalId: true },
              },
            },
          },
          placements: {
            where: { userId },
            include: {
              item: { select: { id: true } },
              bin: { select: { externalId: true } },
            },
          },
        },
      },
    },
  });

  if (!scene?.classify) {
    return NextResponse.json(
      { error: "Classify scene not found." },
      { status: 404 },
    );
  }

  try {
    const placementMap = new Map<string, string | null>();
    scene.classify.placements.forEach((placement) => {
      placementMap.set(placement.itemId, placement.bin?.externalId ?? null);
    });

    const itemResults = scene.classify.items.map((item) => {
      const assignedBinId = placementMap.get(item.id) ?? null;
      const hasPlacement = Boolean(assignedBinId);

      // Only reveal correct bin for items the user has actually placed.
      // Unplaced items get null — no answer leaks.
      const correctBinId = hasPlacement
        ? (item.correctBin?.externalId ?? null)
        : null;
      const correct = Boolean(
        hasPlacement && correctBinId && assignedBinId === correctBinId,
      );

      return {
        itemId: item.externalId,
        correct,
        assignedBinId,
        correctBinId,
        hasPlacement,
      };
    });

    const total = itemResults.length;
    const correctCount = itemResults.filter((item) => item.correct).length;
    const incorrect = Math.max(0, total - correctCount);
    const score = total ? Math.round((correctCount / total) * 100) : 0;
    const overall = {
      total,
      correct: correctCount,
      incorrect,
      score,
    };

    const breakdown = {
      type: "classify" as const,
      items: itemResults.map((item) => ({
        itemId: item.itemId,
        assignedBinId: item.assignedBinId,
        // Only persist correctBinId for placed items — no answer leaks.
        correctBinId: item.hasPlacement ? item.correctBinId : null,
        accurate: item.correct,
      })),
      overall,
    };

    const record = await prisma.simulationSceneScore.upsert({
      where: {
        sceneId_userId: {
          sceneId: scene.id,
          userId,
        },
      },
      create: {
        sceneId: scene.id,
        userId,
        score,
        maxScore: 100,
        status: SimulationSceneScoreStatus.completed,
        breakdown,
      },
      update: {
        score,
        maxScore: 100,
        status: SimulationSceneScoreStatus.completed,
        breakdown,
        error: null,
      },
      select: {
        updatedAt: true,
        breakdown: true,
      },
    });

    const overallScore = await recomputeOverallScore(
      scene.task.sessionId,
      userId,
    );

    emitScoringUpdate({
      type: "scene-update",
      sessionId: scene.task.sessionId,
      overallScore,
      scene: {
        sceneId: scene.id,
        sceneType: scene.type,
        status: SimulationSceneScoreStatus.completed,
        score,
        maxScore: 100,
        breakdown: record.breakdown as Record<string, unknown>,
        updatedAt: record.updatedAt.toISOString(),
      },
    });

    return NextResponse.json(
      {
        overall,
        items: itemResults
          .filter((item) => item.hasPlacement)
          .map((item) => ({
            itemId: item.itemId,
            correct: item.correct,
          })),
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SceneScoringError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error({ error: String(error) }, "[ClassifyScore] Unexpected failure");
    return NextResponse.json(
      { error: "Unexpected error while scoring classify scene" },
      { status: 500 },
    );
  }
}
