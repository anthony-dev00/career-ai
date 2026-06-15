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
      type: "CHOICE",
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
      choice: {
        include: {
          stages: {
            include: {
              options: {
                select: {
                  id: true,
                  externalId: true,
                  label: true,
                },
              },
              correctOptions: {
                include: {
                  option: {
                    select: { externalId: true, label: true, id: true },
                  },
                },
              },
            },
          },
        },
      },
      choiceStageResponses: {
        where: { userId },
        include: {
          selections: {
            include: {
              option: { select: { externalId: true } },
            },
          },
          stage: { select: { id: true } },
        },
      },
    },
  });

  if (!scene?.choice) {
    return NextResponse.json(
      { error: "Choice scene not found." },
      { status: 404 },
    );
  }

  try {
    const selectionMap = new Map<string, string[]>();
    scene.choiceStageResponses.forEach((response) => {
      const selections = response.selections.map(
        (selection) => selection.option.externalId,
      );
      selectionMap.set(response.stageId, selections);
    });

    const stageResults = scene.choice.stages.map((stage) => {
      const selectedOptionIds = selectionMap.get(stage.id) ?? [];
      const hasResponse = selectedOptionIds.length > 0;

      // Only reveal correct options for stages the user has actually answered.
      // Unanswered stages get empty arrays — no answer leaks.
      const correctOptionDetails = hasResponse
        ? stage.correctOptions.map((entry) => {
            const optionId = entry.option.externalId ?? entry.option.id;
            return {
              id: optionId,
              label: entry.option.label,
            };
          })
        : [];
      const correctOptions = correctOptionDetails.map((option) => option.id);
      const normalizedSelected = normalizeSet(selectedOptionIds);
      const normalizedCorrect = hasResponse
        ? normalizeSet(
            stage.correctOptions.map(
              (entry) => entry.option.externalId ?? entry.option.id,
            ),
          )
        : [];
      const correct =
        hasResponse &&
        normalizedSelected.length === normalizedCorrect.length &&
        normalizedSelected.every(
          (value, idx) => value === normalizedCorrect[idx],
        );

      return {
        stageId: stage.externalId ?? stage.id,
        correct,
        correctOptions,
        correctOptionDetails,
        selectedOptionIds,
      };
    });

    const total = stageResults.length;
    const correctCount = stageResults.filter((stage) => stage.correct).length;
    const incorrect = Math.max(0, total - correctCount);
    const score = total ? Math.round((correctCount / total) * 100) : 0;
    const overall = {
      total,
      correct: correctCount,
      incorrect,
      score,
    };

    const breakdown = {
      type: "choice" as const,
      overall,
      stages: stageResults.map((stage) => ({
        stageId: stage.stageId,
        correctOptions: stage.correctOptions,
        correctOptionDetails: stage.correctOptionDetails,
        selectedOptionIds: stage.selectedOptionIds,
        isCorrect: stage.correct,
      })),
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
        stages: stageResults,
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

    logger.error({ error: String(error) }, "[ChoiceScore] Unexpected failure");
    return NextResponse.json(
      { error: "Unexpected error while scoring choice scene" },
      { status: 500 },
    );
  }
}

function normalizeSet(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
}
