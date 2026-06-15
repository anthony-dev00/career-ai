import {
  Prisma,
  SimulationSceneScoreStatus,
  SimulationSceneType,
} from "@thorneai/db";

import { toPrismaJsonValue } from "@/lib/json/prisma";
import { logger } from "@/lib/logger";

import { prisma } from "@/lib/prisma";
import { emitScoringUpdate } from "@/lib/simulation/scoring/bus";
import type { SceneScoreBreakdown } from "@/types/simulations/scoring";

const SCENE_TYPE_WEIGHTS: Record<SimulationSceneType, number> = {
  [SimulationSceneType.CHOICE]: 0.3,
  [SimulationSceneType.CLASSIFY]: 0.2,
  [SimulationSceneType.INTERACTION]: 0.5,
  [SimulationSceneType.DESCRIPTION]: 0,
};

const FALLBACK_SCENE_WEIGHT = 0.1;

export class SceneScoringError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SceneScoringError";
    this.status = status;
  }
}

interface ScoreContext {
  sceneId: string;
  userId: string;
}

interface ScoringContext extends ScoreContext {
  sessionId: string;
  taskId: string;
  taskName: string | null;
  taskDescription: string | null;
  sceneTitle: string | null;
  sceneType: SimulationSceneType;
}

type SceneWithScoringIncludes = Prisma.SimulationSceneGetPayload<{
  include: {
    task: {
      select: {
        id: true;
        sessionId: true;
        name: true;
        description: true;
      };
    };
    choice: {
      include: {
        stages: {
          include: {
            correctOptions: {
              include: {
                option: true;
              };
            };
          };
        };
      };
    };
    classify: {
      include: {
        items: {
          include: {
            correctBin: {
              select: {
                externalId: true;
              };
            };
          };
        };
      };
    };
  };
}>;

function normalizeSet(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
}

function broadcastSceneUpdate(
  context: ScoringContext,
  options: {
    status: SimulationSceneScoreStatus;
    score?: number | null;
    maxScore?: number | null;
    breakdown?: SceneScoreBreakdown | null;
    error?: string | null;
    progress?: number;
    message?: string;
    updatedAt?: Date;
    overallScore?: number | null;
  },
) {
  emitScoringUpdate({
    type: "scene-update",
    sessionId: context.sessionId,
    overallScore: options.overallScore,
    scene: {
      sceneId: context.sceneId,
      sceneType: context.sceneType,
      taskId: context.taskId,
      taskName: context.taskName,
      taskDescription: context.taskDescription,
      sceneTitle: context.sceneTitle,
      status: options.status,
      score: options.score ?? undefined,
      maxScore: options.maxScore ?? undefined,
      breakdown: options.breakdown ?? null,
      error: options.error ?? null,
      updatedAt: (options.updatedAt ?? new Date()).toISOString(),
      progress: options.progress,
      message: options.message,
    },
  });
}

async function persistScore(options: {
  context: ScoringContext;
  score: number;
  maxScore: number;
  breakdown: SceneScoreBreakdown;
}) {
  const { context } = options;
  const record = await prisma.simulationSceneScore.upsert({
    where: {
      sceneId_userId: {
        sceneId: context.sceneId,
        userId: context.userId,
      },
    },
    create: {
      sceneId: context.sceneId,
      userId: context.userId,
      score: options.score,
      maxScore: options.maxScore,
      status: SimulationSceneScoreStatus.completed,
      breakdown: toPrismaJsonValue(options.breakdown),
    },
    update: {
      score: options.score,
      maxScore: options.maxScore,
      status: SimulationSceneScoreStatus.completed,
      breakdown: toPrismaJsonValue(options.breakdown),
      error: null,
    },
    select: {
      score: true,
      maxScore: true,
      status: true,
      breakdown: true,
      updatedAt: true,
      error: true,
    },
  });

  const overallScore = await recomputeOverallScore(
    context.sessionId,
    context.userId,
  );
  broadcastSceneUpdate(context, {
    status: record.status,
    score: record.score,
    maxScore: record.maxScore,
    breakdown: record.breakdown as SceneScoreBreakdown,
    error: record.error,
    progress: 100,
    message: "Scoring complete",
    updatedAt: record.updatedAt,
    overallScore,
  });
}

async function scoreChoiceScene(
  context: ScoringContext,
  scene: SceneWithScoringIncludes,
) {
  if (!scene?.choice) {
    throw new SceneScoringError("Choice scene data is missing", 422);
  }

  const responses = await prisma.simulationChoiceStageResponse.findMany({
    where: {
      sceneId: context.sceneId,
      userId: context.userId,
    },
    include: {
      selections: {
        include: {
          option: {
            select: {
              externalId: true,
            },
          },
        },
      },
    },
  });

  const selectionMap = new Map<string, string[]>();
  responses.forEach((response) => {
    selectionMap.set(
      response.stageId,
      response.selections.map((selection) => selection.option.externalId),
    );
  });

  const stageBreakdown = scene.choice.stages.map((stage) => {
    const selectedOptionIds = selectionMap.get(stage.id) ?? [];
    const correctOptionDetails = stage.correctOptions.map((entry) => ({
      id: entry.option.externalId ?? entry.option.id,
      label: entry.option.label,
    }));
    const correctOptions = correctOptionDetails.map((entry) => entry.id);
    const correct =
      JSON.stringify(normalizeSet(selectedOptionIds)) ===
      JSON.stringify(normalizeSet(correctOptions));
    return {
      stageId: stage.externalId,
      correct,
      selectedOptionIds,
      correctOptions,
      correctOptionDetails,
    };
  });

  const correctStages = stageBreakdown.filter((stage) => stage.correct).length;
  const totalStages = stageBreakdown.length;
  const score = totalStages ? (correctStages / totalStages) * 100 : 0;

  await persistScore({
    context,
    score,
    maxScore: 100,
    breakdown: {
      type: "choice",
      correctStages,
      totalStages,
      stages: stageBreakdown.map((entry) => ({
        stageId: entry.stageId,
        isCorrect: entry.correct,
        selectedOptionIds: entry.selectedOptionIds,
        correctOptions: entry.correctOptions,
        correctOptionDetails: entry.correctOptionDetails,
      })),
    },
  });
}

async function scoreClassifyScene(
  context: ScoringContext,
  scene: SceneWithScoringIncludes,
) {
  if (!scene?.classify) {
    throw new SceneScoringError("Classification scene data is missing", 422);
  }

  const placements = await prisma.simulationClassifyPlacement.findMany({
    where: {
      sceneId: context.sceneId,
      userId: context.userId,
    },
    include: {
      bin: {
        select: { externalId: true },
      },
      item: {
        select: { id: true },
      },
    },
  });

  const placementMap = new Map<string, string | null>();
  placements.forEach((placement) => {
    placementMap.set(placement.itemId, placement.bin?.externalId ?? null);
  });

  const itemBreakdown = scene.classify.items.map((item) => {
    const assignedBinId = placementMap.get(item.id) ?? null;
    const correctBinId = item.correctBin?.externalId ?? null;
    const accurate = Boolean(
      assignedBinId && correctBinId && assignedBinId === correctBinId,
    );
    return {
      itemId: item.externalId,
      assignedBinId,
      correctBinId,
      accurate,
      distance: accurate ? 0 : 1,
    };
  });

  const totalItems = itemBreakdown.length;
  const accurateItems = itemBreakdown.filter((item) => item.accurate).length;
  const score = totalItems ? (accurateItems / totalItems) * 100 : 0;

  await persistScore({
    context,
    score,
    maxScore: 100,
    breakdown: {
      type: "classify",
      distance: totalItems ? (totalItems - accurateItems) / totalItems : 0,
      items: itemBreakdown,
    },
  });
}

async function scoreDescriptionScene(context: ScoringContext) {
  await persistScore({
    context,
    score: 100,
    maxScore: 100,
    breakdown: {
      type: "description",
      note: "Marked complete",
    },
  });
}

async function buildScoringContext(context: ScoreContext) {
  const scene: SceneWithScoringIncludes | null =
    await prisma.simulationScene.findFirst({
      where: {
        id: context.sceneId,
        task: { session: { userId: context.userId } },
      },
      include: {
        task: {
          select: {
            id: true,
            sessionId: true,
            name: true,
            description: true,
          },
        },
        choice: {
          include: {
            stages: {
              include: {
                correctOptions: {
                  include: {
                    option: true,
                  },
                },
              },
            },
          },
        },
        classify: {
          include: {
            items: {
              include: {
                correctBin: {
                  select: { externalId: true },
                },
              },
            },
          },
        },
      },
    });

  if (!scene) {
    throw new SceneScoringError("Scene not found", 404);
  }

  const scoringContext: ScoringContext = {
    sceneId: scene.id,
    userId: context.userId,
    sessionId: scene.task.sessionId,
    taskId: scene.task.id,
    taskName: scene.task.name ?? null,
    taskDescription: scene.task.description ?? null,
    sceneTitle: scene.title ?? null,
    sceneType: scene.type,
  };

  return {
    scene,
    scoringContext,
  };
}

export async function scoreScene(context: ScoreContext) {
  const { scene, scoringContext } = await buildScoringContext(context);

  broadcastSceneUpdate(scoringContext, {
    status: SimulationSceneScoreStatus.running,
    progress: 20,
    message: "Scoring in progress…",
  });

  switch (scene.type) {
    case SimulationSceneType.CHOICE:
      await scoreChoiceScene(scoringContext, scene);
      break;
    case SimulationSceneType.CLASSIFY:
      await scoreClassifyScene(scoringContext, scene);
      break;
    case SimulationSceneType.DESCRIPTION:
      await scoreDescriptionScene(scoringContext);
      break;
    case SimulationSceneType.INTERACTION:
      throw new SceneScoringError(
        "Interaction scenes use turn-by-turn scoring.",
        400,
      );
    default:
      throw new SceneScoringError("Unsupported scene type", 400);
  }
}

export function queueSceneScoring(context: ScoreContext) {
  void (async () => {
    try {
      const latestScore = await prisma.simulationSceneScore.findFirst({
        where: {
          sceneId: context.sceneId,
          userId: context.userId,
        },
        select: {
          status: true,
        },
        orderBy: { updatedAt: "desc" },
      });

      if (
        latestScore?.status === SimulationSceneScoreStatus.running ||
        latestScore?.status === SimulationSceneScoreStatus.completed
      ) {
        return;
      }

      await scoreScene(context);
    } catch (error) {
      logger.warn({
        sceneId: context.sceneId,
        userId: context.userId,
        error: String(error),
      }, "[Scoring] Failed to queue scene scoring");
    }
  })();
}

export async function recomputeOverallScore(sessionId: string, userId: string) {
  const rows = await prisma.simulationSceneScore.findMany({
    where: {
      status: SimulationSceneScoreStatus.completed,
      scene: {
        task: {
          sessionId,
          session: { userId },
        },
        type: {
          in: [
            SimulationSceneType.CHOICE,
            SimulationSceneType.CLASSIFY,
            SimulationSceneType.INTERACTION,
            SimulationSceneType.DESCRIPTION,
          ],
        },
      },
    },
    select: {
      score: true,
      maxScore: true,
      scene: {
        select: { type: true },
      },
    },
  });

  if (!rows.length) {
    await prisma.simulationSession.update({
      where: { id: sessionId },
      data: { overallScore: null },
    });
    return null;
  }

  const aggregate = rows.reduce(
    (acc, entry) => {
      if (!entry.maxScore) {
        return acc;
      }
      const weight =
        SCENE_TYPE_WEIGHTS[entry.scene.type] ?? FALLBACK_SCENE_WEIGHT;
      return {
        weightedSum: acc.weightedSum + weight * (entry.score / entry.maxScore),
        totalWeight: acc.totalWeight + weight,
      };
    },
    { weightedSum: 0, totalWeight: 0 },
  );

  if (aggregate.totalWeight <= 0) {
    await prisma.simulationSession.update({
      where: { id: sessionId },
      data: { overallScore: null },
    });
    return null;
  }

  const normalized = Math.round(
    Math.max(
      0,
      Math.min(100, (aggregate.weightedSum / aggregate.totalWeight) * 100),
    ),
  );

  await prisma.simulationSession.update({
    where: { id: sessionId },
    data: { overallScore: normalized },
  });

  return normalized;
}

export async function ensureSessionScoreCoverage(
  sessionId: string,
  userId: string,
) {
  const scenes = await prisma.simulationScene.findMany({
    where: {
      task: {
        sessionId,
        session: { userId },
      },
      type: {
        in: [
          SimulationSceneType.CHOICE,
          SimulationSceneType.CLASSIFY,
          SimulationSceneType.DESCRIPTION,
        ],
      },
      progress: {
        some: {
          userId,
          completed: true,
        },
      },
    },
    select: {
      id: true,
      scores: {
        where: { userId },
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: { status: true },
      },
    },
  });

  for (const scene of scenes) {
    const status = scene.scores[0]?.status ?? null;
    if (
      status === SimulationSceneScoreStatus.completed ||
      status === SimulationSceneScoreStatus.running
    ) {
      continue;
    }
    queueSceneScoring({
      sceneId: scene.id,
      userId,
    });
  }
}
