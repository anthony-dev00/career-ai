import type { Prisma, PrismaClient } from "@thorneai/db";
import { SimulationChoiceStageMode, SimulationSceneType } from "@thorneai/db";

import { logger } from "@/lib/logger";

import type {
  ChoiceSceneContent,
  ClassifySceneContent,
  InteractionSceneContent,
} from "@/types/simulations/tasks";
import type { Markdown as DescriptionSceneMarkdown } from "@/types/simulations/description-scene";

import { ensureAgentProfileForInteraction } from "@/lib/simulation/interaction/agent-registry";
import {
  INTERACTION_TURN_LIMIT,
  MAX_SCENES_PER_TASK,
  MAX_TASKS,
} from "@/lib/simulation/generation/constants";
import { extractCorrectOptionIds } from "@/lib/simulation/generation/correct-options";
import { prisma } from "@/lib/prisma";

type DbClient = PrismaClient | Prisma.TransactionClient;

const getClient = (client?: DbClient) => client ?? prisma;

const isPrismaClient = (client: DbClient): client is PrismaClient =>
  typeof (client as PrismaClient).$transaction === "function";

const runWithTransaction = async <T>(
  client: DbClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
) => {
  if (isPrismaClient(client)) {
    return client.$transaction((tx) => fn(tx));
  }
  return fn(client);
};

const logManagerEvent = (message: string, meta?: Record<string, unknown>) => {
  logger.debug(meta ?? {}, `[SimulationManager] ${message}`);
};

const assertTaskLimit = async (sessionId: string, db: DbClient) => {
  const taskCount = await db.simulationTask.count({ where: { sessionId } });
  if (taskCount >= MAX_TASKS) {
    throw new Error(
      `Session already has ${taskCount} tasks. Max allowed is ${MAX_TASKS}.`,
    );
  }
};

const assertSceneLimit = async (taskId: string, db: DbClient) => {
  const sceneCount = await db.simulationScene.count({ where: { taskId } });
  if (sceneCount >= MAX_SCENES_PER_TASK) {
    throw new Error(
      `Task already has ${sceneCount} scenes. Max allowed is ${MAX_SCENES_PER_TASK}.`,
    );
  }
};

interface CreateSimulationSessionParams {
  userId: string;
  organizationId: string;
  cluster?: string | null;
  role?: string | null;
  name?: string | null;
  description?: string | null;
  goal?: string | null;
}

interface CreateSimulationTaskParams {
  sessionId: string;
  name?: string | null;
  description?: string | null;
  goal?: string | null;
}

interface CreateSceneBase {
  taskId: string;
  title?: string | null;
  description?: string | null;
  client?: DbClient;
}

interface CreateChoiceSceneParams extends CreateSceneBase {
  content: ChoiceSceneContent;
}

interface CreateClassifySceneParams extends CreateSceneBase {
  content: ClassifySceneContent;
}

interface CreateInteractionSceneParams extends CreateSceneBase {
  content: InteractionSceneContent;
  cluster?: string | null;
  role?: string | null;
}

interface CreateDescriptionSceneParams extends CreateSceneBase {
  markdown: DescriptionSceneMarkdown;
}

export async function createSimulationSession(
  params: CreateSimulationSessionParams,
  client?: DbClient,
) {
  const db = getClient(client);
  logManagerEvent("Creating simulation session.", {
    userId: params.userId,
    organizationId: params.organizationId,
    cluster: params.cluster ?? null,
    role: params.role ?? null,
  });
  const session = await db.simulationSession.create({
    data: {
      userId: params.userId,
      organizationId: params.organizationId,
      cluster: params.cluster ?? null,
      role: params.role ?? null,
      name: params.name ?? null,
      description: params.description ?? null,
      goal: params.goal ?? null,
    },
    include: {
      tasks: true,
    },
  });
  logManagerEvent("Simulation session created.", {
    sessionId: session.id,
    taskCount: session.tasks.length,
  });
  return session;
}

export async function createSimulationTask(
  params: CreateSimulationTaskParams,
  client?: DbClient,
) {
  const db = getClient(client);
  await assertTaskLimit(params.sessionId, db);
  logManagerEvent("Creating simulation task.", {
    sessionId: params.sessionId,
  });
  const task = await db.simulationTask.create({
    data: {
      sessionId: params.sessionId,
      name: params.name ?? null,
      description: params.description ?? null,
      goal: params.goal ?? null,
    },
    include: {
      scenes: true,
    },
  });
  logManagerEvent("Simulation task created.", {
    taskId: task.id,
    sessionId: params.sessionId,
    sceneCount: task.scenes.length,
  });
  return task;
}

export async function createChoiceScene(
  params: CreateChoiceSceneParams,
  client?: DbClient,
) {
  const db = getClient(client);
  logManagerEvent("Creating CHOICE scene.", {
    taskId: params.taskId,
    title: params.title ?? null,
  });

  const choiceScene = await runWithTransaction(db, async (tx) => {
    await assertSceneLimit(params.taskId, tx);
    const scene = await tx.simulationScene.create({
      data: {
        taskId: params.taskId,
        type: SimulationSceneType.CHOICE,
        title: params.title ?? null,
        description: params.description ?? null,
      },
    });

    const choice = await tx.simulationSceneChoice.create({
      data: {
        sceneId: scene.id,
        helpTip: params.content.helpTip ?? null,
        rawContent: params.content as unknown as Prisma.InputJsonValue,
      },
    });

    for (const [stageIndex, stage] of params.content.stages.entries()) {
      const mode =
        stage.mode === "multi"
          ? SimulationChoiceStageMode.multi
          : SimulationChoiceStageMode.single;

      const createdStage = await tx.simulationChoiceStage.create({
        data: {
          choiceId: choice.id,
          externalId: stage.id,
          order: stageIndex,
          question: stage.question,
          allowUnsure: stage.allowUnsure ?? false,
          mode,
        },
      });

      const optionRecords = [];
      for (const option of stage.options) {
        const createdOption = await tx.simulationChoiceOption.create({
          data: {
            stageId: createdStage.id,
            externalId: option.id,
            label: option.label,
            imageUrl: option.image ?? null,
          },
        });
        optionRecords.push(createdOption);
      }

      const correctExternalIds = extractCorrectOptionIds(stage);
      if (correctExternalIds.length !== 1) {
        throw new Error(
          `Choice stage "${stage.id}" must declare exactly one correct option, but received ${correctExternalIds.length}.`,
        );
      }

      const correctOptionIds = optionRecords
        .filter((option) => correctExternalIds.includes(option.externalId))
        .map((option) => option.id);

      if (correctOptionIds.length !== 1) {
        throw new Error(
          `Choice stage "${stage.id}" referenced ${correctExternalIds.join(
            ", ",
          )} but those IDs do not map cleanly to a single option.`,
        );
      }

      await tx.simulationChoiceStageCorrectOption.create({
        data: {
          stageId: createdStage.id,
          optionId: correctOptionIds[0],
        },
      });
    }

    return tx.simulationScene.findUniqueOrThrow({
      where: { id: scene.id },
      include: {
        choice: {
          include: {
            stages: {
              include: {
                options: true,
                correctOptions: {
                  include: {
                    option: true,
                  },
                },
              },
              orderBy: { order: "asc" },
            },
          },
        },
      },
    });
  });

  logManagerEvent("CHOICE scene created.", {
    sceneId: choiceScene.id,
    taskId: params.taskId,
  });

  return choiceScene;
}

export async function createClassifyScene(
  params: CreateClassifySceneParams,
  client?: DbClient,
) {
  const db = getClient(client);
  logManagerEvent("Creating CLASSIFY scene.", {
    taskId: params.taskId,
    title: params.title ?? null,
  });

  const classifyScene = await runWithTransaction(db, async (tx) => {
    await assertSceneLimit(params.taskId, tx);
    const scene = await tx.simulationScene.create({
      data: {
        taskId: params.taskId,
        type: SimulationSceneType.CLASSIFY,
        title: params.title ?? null,
        description: params.description ?? null,
      },
    });

    const classify = await tx.simulationSceneClassify.create({
      data: {
        sceneId: scene.id,
        helpTip: params.content.helpTip ?? null,
        itemsHeading: params.content.labels?.itemsHeading ?? null,
        submitTitle: params.content.labels?.submitTitle ?? null,
        emptyStateMessage: params.content.labels?.emptyStateMessage ?? null,
        rawContent: params.content as unknown as Prisma.InputJsonValue,
      },
    });

    const declaredBinIds = new Set(params.content.bins.map((bin) => bin.id));
    const orphanedItems = params.content.items.filter((item) => {
      const normalized =
        typeof item.binId === "string" && item.binId.trim().length
          ? item.binId.trim()
          : null;
      return !normalized || !declaredBinIds.has(normalized);
    });
    if (orphanedItems.length > 0) {
      throw new Error(
        `Each classify item must include a valid binId. Missing assignments for: ${orphanedItems
          .map((item) => item.id)
          .join(", ")}`,
      );
    }

    const binRecords = [];
    for (const [index, bin] of params.content.bins.entries()) {
      const createdBin = await tx.simulationClassifyBin.create({
        data: {
          classifyId: classify.id,
          externalId: bin.id,
          order: index,
          name: bin.name,
          description: bin.description ?? null,
          color: bin.color ?? null,
          bgColor: bin.bgColor ?? null,
          borderColor: bin.borderColor ?? null,
        },
      });
      binRecords.push(createdBin);
    }

    const binIdByExternal = new Map(
      binRecords.map((bin) => [bin.externalId, bin.id]),
    );

    for (const item of params.content.items) {
      const correctBinExternalId =
        typeof item.binId === "string" && item.binId.trim().length
          ? item.binId.trim()
          : null;
      const correctBinId = correctBinExternalId
        ? (binIdByExternal.get(correctBinExternalId) ?? null)
        : null;

      if (!correctBinExternalId || !correctBinId) {
        throw new Error(
          `Classify item "${item.id}" must reference a declared bin. Received "${correctBinExternalId ?? ""}".`,
        );
      }

      await tx.simulationClassifyItem.create({
        data: {
          classifyId: classify.id,
          externalId: item.id,
          name: item.name,
          imageUrl: item.image ?? null,
          imageQuery:
            typeof (item as Record<string, unknown>)?.imageQuery === "string"
              ? ((item as Record<string, unknown>).imageQuery as string)
              : null,
          correctBinId,
        },
      });
    }

    return tx.simulationScene.findUniqueOrThrow({
      where: { id: scene.id },
      include: {
        classify: {
          include: {
            bins: {
              orderBy: { order: "asc" },
            },
            items: {
              include: {
                correctBin: true,
              },
            },
          },
        },
      },
    });
  });

  logManagerEvent("CLASSIFY scene created.", {
    sceneId: classifyScene.id,
    taskId: params.taskId,
  });

  return classifyScene;
}

export async function createInteractionScene(
  params: CreateInteractionSceneParams,
  client?: DbClient,
) {
  const db = getClient(client);
  logManagerEvent("Creating INTERACTION scene.", {
    taskId: params.taskId,
    title: params.title ?? null,
    cluster: params.cluster ?? null,
    role: params.role ?? null,
  });

  const interactionScene = await runWithTransaction(db, async (tx) => {
    await assertSceneLimit(params.taskId, tx);
    const scene = await tx.simulationScene.create({
      data: {
        taskId: params.taskId,
        type: SimulationSceneType.INTERACTION,
        title: params.title ?? null,
        description: params.description ?? null,
      },
    });

    const requestedMaxTurns = params.content.limits?.maxTurns ?? 12;
    const resolvedMaxTurns = Math.min(
      Math.max(requestedMaxTurns, 20),
      INTERACTION_TURN_LIMIT,
    );

    const interaction = await tx.simulationSceneInteraction.create({
      data: {
        sceneId: scene.id,
        personaName: params.content.persona.name,
        personaRole: params.content.persona.role ?? null,
        personaStyle: params.content.persona.style ?? null,
        briefingOpening: params.content.briefing.opening,
        briefingSummary: params.content.briefing.summary ?? null,
        briefingSetting: params.content.briefing.setting ?? null,
        difficulty: params.content.difficulty ?? null,
        readingLevel: params.content.readingLevel ?? null,
        voiceId: params.content.persona.voice?.voiceId ?? null,
        voiceModelId: params.content.persona.voice?.modelId ?? null,
        maxTurns: resolvedMaxTurns,
        maxDurationSec: params.content.limits?.maxDurationSec ?? 480,
      },
    });

    if (params.content.objectives.length) {
      await tx.interactionObjective.createMany({
        data: params.content.objectives.map((objective, index) => ({
          interactionId: interaction.id,
          order: index,
          label: objective.label,
          description: objective.description ?? null,
          completionSignal: objective.completionSignal ?? null,
        })),
      });
    }

    if (params.content?.rubric?.length) {
      await tx.interactionRubricItem.createMany({
        data: params.content.rubric.map((item) => ({
          interactionId: interaction.id,
          key: item.key,
          weight: item.weight,
          description: item.description,
        })),
      });
    }

    await ensureAgentProfileForInteraction({
      tx,
      interactionId: interaction.id,
      content: params.content,
      cluster: params.cluster ?? null,
      role: params.role ?? null,
    });

    return tx.simulationScene.findUniqueOrThrow({
      where: { id: scene.id },
      include: {
        interaction: {
          include: {
            objectives: { orderBy: { order: "asc" } },
            rubricItems: { orderBy: { weight: "desc" } },
            agentProfiles: true,
          },
        },
      },
    });
  });

  logManagerEvent("INTERACTION scene created.", {
    sceneId: interactionScene.id,
    taskId: params.taskId,
  });

  return interactionScene;
}

export async function createDescriptionScene(
  params: CreateDescriptionSceneParams,
  client?: DbClient,
) {
  const db = getClient(client);
  logManagerEvent("Creating DESCRIPTION scene.", {
    taskId: params.taskId,
    title: params.title ?? null,
  });

  const descriptionScene = await runWithTransaction(db, async (tx) => {
    await assertSceneLimit(params.taskId, tx);
    const scene = await tx.simulationScene.create({
      data: {
        taskId: params.taskId,
        type: SimulationSceneType.DESCRIPTION,
        title: params.title ?? null,
        description: params.description ?? null,
      },
    });

    await tx.simulationSceneDescription.create({
      data: {
        sceneId: scene.id,
        markdown: params.markdown,
      },
    });

    return tx.simulationScene.findUniqueOrThrow({
      where: { id: scene.id },
      include: {
        descriptionDocument: true,
      },
    });
  });

  logManagerEvent("DESCRIPTION scene created.", {
    sceneId: descriptionScene.id,
    taskId: params.taskId,
  });

  return descriptionScene;
}
