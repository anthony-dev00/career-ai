import { prisma } from "@/lib/prisma";
import { Prisma } from "@thorneai/db";

export class SceneProgressError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SceneProgressError";
    this.status = status;
  }
}

interface SaveChoiceStageSelectionsParams {
  userId: string;
  sceneId: string;
  stageExternalId: string;
  selectedOptionExternalIds: string[];
  completed?: boolean;
}

interface SaveClassifyPlacementsParams {
  userId: string;
  sceneId: string;
  placements: Array<{
    itemId: string;
    binId: string | null;
  }>;
  completed?: boolean;
  previousPlacements?: Record<string, string | null> | null;
}

async function upsertSceneProgress(
  tx: Prisma.TransactionClient,
  params: { sceneId: string; userId: string; completed: boolean },
) {
  const completedAt = params.completed ? new Date() : null;
  await tx.simulationSceneProgress.upsert({
    where: {
      sceneId_userId: {
        sceneId: params.sceneId,
        userId: params.userId,
      },
    },
    create: {
      sceneId: params.sceneId,
      userId: params.userId,
      completed: params.completed,
      completedAt,
    },
    update: {
      completed: params.completed,
      completedAt,
    },
  });
}

export async function markSceneCompleted(sceneId: string, userId: string) {
  const completedAt = new Date();
  await prisma.simulationSceneProgress.upsert({
    where: {
      sceneId_userId: {
        sceneId,
        userId,
      },
    },
    create: {
      sceneId,
      userId,
      completed: true,
      completedAt,
    },
    update: {
      completed: true,
      completedAt,
    },
  });
}

export async function saveChoiceStageSelections({
  userId,
  sceneId,
  stageExternalId,
  selectedOptionExternalIds,
  completed,
}: SaveChoiceStageSelectionsParams) {
  const uniqueSelectedOptionIds = Array.from(
    new Set(selectedOptionExternalIds.filter(Boolean))
  );

  const result = await prisma.$transaction(async (tx) => {
    const scene = await tx.simulationScene.findFirst({
      where: {
        id: sceneId,
        task: {
          session: {
            userId,
          },
        },
      },
      include: {
        choice: {
          include: {
            stages: {
              include: {
                options: true,
              },
            },
          },
        },
      },
    });

    if (!scene) {
      throw new SceneProgressError("Scene not found", 404);
    }

    if (!scene.choice) {
      throw new SceneProgressError(
        "Scene does not support choice selections",
        400
      );
    }

    const stage = scene.choice.stages.find(
      (entry) => entry.externalId === stageExternalId
    );

    if (!stage) {
      throw new SceneProgressError("Stage not found for this scene", 404);
    }

    const selectedOptions = stage.options.filter((option) =>
      uniqueSelectedOptionIds.includes(option.externalId)
    );

    const missingSelections = uniqueSelectedOptionIds.filter(
      (externalId) =>
        !selectedOptions.some((option) => option.externalId === externalId)
    );

    if (missingSelections.length > 0) {
      throw new SceneProgressError(
        `Unknown option(s): ${missingSelections.join(", ")}`,
        400
      );
    }

    const compositeKey = {
      sceneId,
      stageId: stage.id,
      userId,
    };

    const existingResponse = await tx.simulationChoiceStageResponse.findUnique({
      where: {
        sceneId_stageId_userId: compositeKey,
      },
      select: { id: true },
    });

    if (selectedOptions.length === 0) {
      if (existingResponse) {
        await tx.simulationChoiceStageResponseOption.deleteMany({
          where: {
            responseId: existingResponse.id,
          },
        });
        await tx.simulationChoiceStageResponse.delete({
          where: {
            sceneId_stageId_userId: compositeKey,
          },
        });
      }

      return {
        stageId: stage.externalId,
        selectedOptionIds: [] as string[],
      };
    }

    const choiceRecord = scene.choice;

    const response = await tx.simulationChoiceStageResponse.upsert({
      where: {
        sceneId_stageId_userId: compositeKey,
      },
      update: {
        updatedAt: new Date(),
      },
      create: {
        sceneId,
        stageId: stage.id,
        choiceId: choiceRecord.id,
        userId,
      },
    });

    await tx.simulationChoiceStageResponseOption.deleteMany({
      where: {
        responseId: response.id,
      },
    });

    if (selectedOptions.length > 0) {
      await tx.simulationChoiceStageResponseOption.createMany({
        data: selectedOptions.map((option) => ({
          responseId: response.id,
          optionId: option.id,
        })),
        skipDuplicates: true,
      });
    }

    if (completed) {
      await assertChoiceCanComplete(tx, {
        choiceId: choiceRecord.id,
        stageCount: choiceRecord.stages.length,
        userId,
      });
      await upsertSceneProgress(tx, {
        sceneId,
        userId,
        completed: true,
      });
    }

    return {
      stageId: stage.externalId,
      selectedOptionIds: selectedOptions.map((option) => option.externalId),
    };
  });

  return result;
}

export async function saveClassifyPlacements({
  userId,
  sceneId,
  placements,
  completed,
  previousPlacements,
}: SaveClassifyPlacementsParams) {
  const result = await prisma.$transaction(async (tx) => {
    const scene = await tx.simulationScene.findFirst({
      where: {
        id: sceneId,
        task: {
          session: {
            userId,
          },
        },
      },
      include: {
        classify: {
          include: {
            items: true,
            bins: true,
          },
        },
      },
    });

    if (!scene) {
      throw new SceneProgressError("Scene not found", 404);
    }

    if (!scene.classify) {
      throw new SceneProgressError(
        "Scene does not support classification progress",
        400
      );
    }

    const itemByExternalId = new Map(
      scene.classify.items.map((item) => [item.externalId, item])
    );
    const binByExternalId = new Map(
      scene.classify.bins.map((bin) => [bin.externalId, bin])
    );
    const binExternalById = new Map(
      scene.classify.bins.map((bin) => [bin.id, bin.externalId]),
    );
    const previousPlacementByExternalId = new Map(
      Object.entries(previousPlacements ?? {}),
    );

    const classifyRecord = scene.classify;

    const normalizedPlacements = placements.map((placement) => {
      const item = itemByExternalId.get(placement.itemId);
      if (!item) {
        throw new SceneProgressError(
          `Unknown item identifier: ${placement.itemId}`,
          400
        );
      }

      let targetBinId: string | null = null;
      if (placement.binId !== null && placement.binId !== undefined) {
        const bin = binByExternalId.get(placement.binId);
        if (!bin) {
          throw new SceneProgressError(
            `Unknown bin identifier: ${placement.binId}`,
            400
          );
        }
        targetBinId = bin.id;
      }

      return {
        classifyDbId: classifyRecord.id,
        itemDbId: item.id,
        itemExternalId: item.externalId,
        binDbId: targetBinId,
        binExternalId: placement.binId ?? null,
        previousExternalBin:
          previousPlacementByExternalId.get(item.externalId) ?? null,
      };
    });

    const existingPlacements = await tx.simulationClassifyPlacement.findMany({
      where: {
        classifyId: classifyRecord.id,
        sceneId,
        userId,
      },
    });
    const existingByItemId = new Map(
      existingPlacements.map((entry) => [entry.itemId, entry]),
    );

    const placementsToPersist: typeof normalizedPlacements = [];
    for (const entry of normalizedPlacements) {
      const existing = existingByItemId.get(entry.itemDbId);
      if (existing?.binId) {
        if (entry.binDbId === existing.binId) {
          continue;
        }
        const existingExternalBin =
          binExternalById.get(existing.binId) ?? null;
        if (entry.previousExternalBin !== existingExternalBin) {
          placementsToPersist.push(entry);
          continue;
        }
        throw new SceneProgressError(
          "Once an item is sorted it can't be moved to another bin.",
          400,
        );
      }

      if (entry.binDbId === null) {
        continue;
      }

      placementsToPersist.push(entry);
    }

    for (const placement of placementsToPersist) {
      await tx.simulationClassifyPlacement.upsert({
        where: {
          classifyId_itemId_userId: {
            classifyId: placement.classifyDbId,
            itemId: placement.itemDbId,
            userId,
          },
        },
        update: {
          binId: placement.binDbId,
          updatedAt: new Date(),
        },
        create: {
          classifyId: placement.classifyDbId,
          sceneId,
          itemId: placement.itemDbId,
          userId,
          binId: placement.binDbId,
        },
      });
    }

    const persistedPlacements = await tx.simulationClassifyPlacement.findMany({
      where: {
        classifyId: classifyRecord.id,
        sceneId,
        userId,
      },
      include: {
        item: { select: { externalId: true } },
        bin: { select: { externalId: true } },
      },
    });

    const responsePlacements = Object.fromEntries(
      persistedPlacements.map((entry) => [
        entry.item.externalId,
        entry.bin?.externalId ?? null,
      ])
    );

    if (completed) {
      await assertClassifyCanComplete(tx, {
        classifyId: classifyRecord.id,
        itemCount: scene.classify.items.length,
        userId,
      });
      await upsertSceneProgress(tx, {
        sceneId,
        userId,
        completed: true,
      });
    }

    return {
      placements: responsePlacements as Record<string, string | null>,
    };
  });

  return result;
}

async function assertChoiceCanComplete(
  tx: Prisma.TransactionClient,
  params: { choiceId: string; stageCount: number; userId: string },
) {
  const responses = await tx.simulationChoiceStageResponse.findMany({
    where: {
      choiceId: params.choiceId,
      userId: params.userId,
    },
    include: {
      selections: true,
    },
  });

  if (responses.length !== params.stageCount) {
    throw new SceneProgressError("Answer every decision stage before finishing.");
  }

  if (responses.some((response) => response.selections.length === 0)) {
    throw new SceneProgressError("Each stage must have at least one selection.");
  }
}

async function assertClassifyCanComplete(
  tx: Prisma.TransactionClient,
  params: { classifyId: string; itemCount: number; userId: string },
) {
  const placements = await tx.simulationClassifyPlacement.count({
    where: {
      classifyId: params.classifyId,
      userId: params.userId,
      binId: {
        not: null,
      },
    },
  });

  if (placements < params.itemCount) {
    throw new SceneProgressError("Sort every item before submitting.");
  }
}
