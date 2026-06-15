import {
  prisma,
  type Prisma,
} from "@thorneai/db";

import { INTERACTION_TURN_LIMIT } from "../generation/constants";
import { extractCorrectOptionIds } from "../generation/correct-options";
import type {
  CreateTasksInput,
  ChoiceSceneInput,
  ClassifySceneInput,
  DescriptionSceneInput,
} from "../../../tools/work-simulation/schemas";
import type { InteractionSceneContent } from "../types/tasks";

export async function updateSessionMetadata(
  sessionId: string,
  input: {
    name: string;
    description: string;
    goal: string;
  },
) {
  await prisma.simulationSession.update({
    where: { id: sessionId },
    data: {
      name: input.name,
      description: input.description,
      goal: input.goal,
    },
  });
}

export async function createSimulationTasks(
  sessionId: string,
  input: CreateTasksInput,
) {
  const createdTasks = await Promise.all(
    input.tasks.map(async (task) => {
      const createdTask = await prisma.simulationTask.create({
        data: {
          sessionId,
          name: task.name,
          description: task.description,
          goal: task.goal,
        },
      });

      return {
        taskId: createdTask.id,
        reference: task.reference,
        createdAt: createdTask.createdAt,
        updatedAt: createdTask.updatedAt,
      };
    }),
  );

  return createdTasks;
}

export async function updateSimulationTaskMetadata(
  taskId: string,
  input: {
    name: string;
    description: string;
    goal: string;
  },
) {
  await prisma.simulationTask.update({
    where: { id: taskId },
    data: {
      name: input.name,
      description: input.description,
      goal: input.goal,
    },
  });
}

export async function createDescriptionScene(
  taskId: string,
  input: DescriptionSceneInput,
) {
  return prisma.simulationScene.create({
    data: {
      taskId,
      type: "DESCRIPTION",
      title: input.title,
      description: input.description,
      descriptionDocument: {
        create: {
          markdown: input.markdown,
        },
      },
    },
    include: {
      descriptionDocument: {
        select: {
          id: true,
          sceneId: true,
          createdAt: true,
          updatedAt: true,
          markdown: true,
        },
      },
    },
  });
}

export async function createChoiceScene(
  taskId: string,
  input: ChoiceSceneInput,
) {
  const correctOptionByStageId = new Map<string, string>();
  for (const stage of input.content.stages) {
    const correctExternalIds = extractCorrectOptionIds(
      stage as unknown as Record<string, unknown>,
    );

    if (correctExternalIds.length !== 1) {
      throw new Error(
        `Choice stage "${stage.id}" must declare exactly one correct option.`,
      );
    }

    const correctExternalId = correctExternalIds[0];
    if (!stage.options.some((option) => option.id === correctExternalId)) {
      throw new Error(
        `Choice stage "${stage.id}" did not map to a valid correct option.`,
      );
    }

    correctOptionByStageId.set(stage.id, correctExternalId);
  }

  const scene = await prisma.simulationScene.create({
    data: {
      taskId,
      type: "CHOICE",
      title: input.title,
      description: input.description,
    },
  });
  try {
    const choice = await prisma.simulationSceneChoice.create({
      data: {
        sceneId: scene.id,
        helpTip: input.content.helpTip ?? null,
        rawContent: input.content as unknown as Prisma.InputJsonValue,
      },
    });

    const stageByExternalId = new Map(
      input.content.stages.map((stage) => [stage.id, stage]),
    );

    const createdStages = await Promise.all(
      input.content.stages.map((stage, stageIndex) =>
        prisma.simulationChoiceStage.create({
          data: {
            choiceId: choice.id,
            externalId: stage.id,
            order: stageIndex,
            question: stage.question,
            allowUnsure: stage.allowUnsure ?? false,
            mode: stage.mode === "multi" ? "multi" : "single",
          },
        }),
      ),
    );

    const correctOptionLinks = await Promise.all(
      createdStages.map(async (createdStage) => {
        const stage = stageByExternalId.get(createdStage.externalId);
        if (!stage) {
          throw new Error(
            `Choice stage "${createdStage.externalId}" did not map to persisted data.`,
          );
        }

        if (stage.options.length > 0) {
          await prisma.simulationChoiceOption.createMany({
            data: stage.options.map((option) => ({
              stageId: createdStage.id,
              externalId: option.id,
              label: option.label,
              imageUrl: option.image ?? null,
            })),
          });
        }

        const optionRecords = await prisma.simulationChoiceOption.findMany({
          where: { stageId: createdStage.id },
          select: {
            id: true,
            externalId: true,
          },
        });

        const correctExternalId = correctOptionByStageId.get(stage.id);
        const correctOption = optionRecords.find(
          (option) => option.externalId === correctExternalId,
        );

        if (!correctOption) {
          throw new Error(
            `Choice stage "${stage.id}" did not map to a valid correct option.`,
          );
        }

        return {
          stageId: createdStage.id,
          optionId: correctOption.id,
        };
      }),
    );

    if (correctOptionLinks.length > 0) {
      await prisma.simulationChoiceStageCorrectOption.createMany({
        data: correctOptionLinks,
      });
    }

    return scene;
  } catch (error) {
    await prisma.simulationScene
      .delete({
        where: { id: scene.id },
      })
      .catch(() => undefined);
    throw error;
  }
}

export async function createClassifyScene(
  taskId: string,
  input: ClassifySceneInput,
) {
  const binIds = new Set(input.content.bins.map((bin) => bin.id));
  for (const item of input.content.items) {
    if (!binIds.has(item.binId)) {
      throw new Error(
        `Classify item "${item.id}" must reference a declared bin.`,
      );
    }
  }

  const scene = await prisma.simulationScene.create({
    data: {
      taskId,
      type: "CLASSIFY",
      title: input.title,
      description: input.description,
    },
  });
  try {
    const classify = await prisma.simulationSceneClassify.create({
      data: {
        sceneId: scene.id,
        helpTip: input.content.helpTip ?? null,
        itemsHeading: input.content.labels?.itemsHeading ?? null,
        submitTitle: input.content.labels?.submitTitle ?? null,
        emptyStateMessage: input.content.labels?.emptyStateMessage ?? null,
        rawContent: input.content as unknown as Prisma.InputJsonValue,
      },
    });

    if (input.content.bins.length > 0) {
      await prisma.simulationClassifyBin.createMany({
        data: input.content.bins.map((bin, index) => ({
          classifyId: classify.id,
          externalId: bin.id,
          order: index,
          name: bin.name,
          description: bin.description ?? null,
          color: bin.color ?? null,
          bgColor: bin.bgColor ?? null,
          borderColor: bin.borderColor ?? null,
        })),
      });
    }

    const binRecords = await prisma.simulationClassifyBin.findMany({
      where: { classifyId: classify.id },
      select: {
        id: true,
        externalId: true,
      },
    });

    const binIdByExternal = new Map(
      binRecords.map((bin) => [bin.externalId, bin.id]),
    );

    const itemRows = input.content.items.map((item) => {
      const correctBinId = binIdByExternal.get(item.binId) ?? null;
      if (!correctBinId) {
        throw new Error(
          `Classify item "${item.id}" must reference a declared bin.`,
        );
      }

      return {
        classifyId: classify.id,
        externalId: item.id,
        name: item.name,
        imageUrl: item.image ?? null,
        imageQuery: item.imageQuery ?? null,
        correctBinId,
      };
    });

    if (itemRows.length > 0) {
      await prisma.simulationClassifyItem.createMany({
        data: itemRows,
      });
    }

    return scene;
  } catch (error) {
    await prisma.simulationScene
      .delete({
        where: { id: scene.id },
      })
      .catch(() => undefined);
    throw error;
  }
}

export async function createInteractionScene(params: {
  taskId: string;
  title: string;
  description: string;
  content: InteractionSceneContent;
  cluster?: string | null;
  role?: string | null;
}) {
  const voiceDescriptor = params.content.persona.voice ?? null;

  return prisma.simulationScene.create({
    data: {
      taskId: params.taskId,
      type: "INTERACTION",
      title: params.title,
      description: params.description,
      interaction: {
        create: {
          personaName: params.content.persona.name,
          personaRole: params.content.persona.role ?? null,
          personaStyle: params.content.persona.style ?? null,
          briefingOpening: params.content.briefing.opening,
          briefingSummary: params.content.briefing.summary ?? null,
          briefingSetting: params.content.briefing.setting ?? null,
          difficulty: params.content.difficulty ?? null,
          readingLevel: params.content.readingLevel ?? null,
          voiceId: voiceDescriptor?.voiceId ?? null,
          voiceModelId: voiceDescriptor?.modelId ?? null,
          maxTurns: Math.min(
            Math.max(params.content.limits.maxTurns, 20),
            INTERACTION_TURN_LIMIT,
          ),
          maxDurationSec: params.content.limits.maxDurationSec,
          ...(params.content.objectives.length > 0
            ? {
                objectives: {
                  create: params.content.objectives.map((objective, index) => ({
                    order: index,
                    label: objective.label,
                    description: objective.description ?? null,
                    completionSignal: objective.completionSignal ?? null,
                  })),
                },
              }
            : {}),
          ...(params.content.rubric.length > 0
            ? {
                rubricItems: {
                  create: params.content.rubric.map((item) => ({
                    key: item.key,
                    weight: item.weight,
                    description: item.description,
                  })),
                },
              }
            : {}),
          agentProfiles: {
            create: {
              agentKey: "primary",
              cluster: params.cluster ?? null,
              role: params.role ?? null,
              speechStyle: params.content.persona.style ?? null,
              fallbackHints: null,
              voiceId: voiceDescriptor?.voiceId ?? null,
              voiceModelId: voiceDescriptor?.modelId ?? null,
              similarityHash: null,
              pineconeVectorId: null,
            },
          },
        },
      },
    },
  });
}
