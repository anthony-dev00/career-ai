import { SimulationChoiceStageMode, prisma } from "@thorneai/db";

import {
  ensureObjectiveCompletionSignal,
  ensureObjectiveId,
} from "../generation/utils";
import {
  SimulationGenerationStateSchema,
  type SimulationGenerationState,
} from "../types/session";

export async function loadSimulationState(
  sessionId: string,
  userId?: string,
): Promise<SimulationGenerationState | null> {
  const choiceResponseWhere = userId ? { userId } : undefined;
  const classifyPlacementWhere = userId ? { userId } : undefined;

  const record = await prisma.simulationSession.findFirst({
    where: {
      id: sessionId,
      ...(userId ? { userId } : {}),
    },
    include: {
      generationJob: {
        select: {
          phase: true,
          status: true,
          message: true,
        },
      },
      tasks: {
        orderBy: { createdAt: "asc" },
        include: {
          scenes: {
            orderBy: { createdAt: "asc" },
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
                  responses: {
                    include: {
                      selections: true,
                    },
                    where: choiceResponseWhere,
                  },
                },
              },
              classify: {
                include: {
                  bins: {
                    orderBy: { order: "asc" },
                  },
                  items: true,
                  placements: {
                    include: {
                      bin: true,
                    },
                    where: classifyPlacementWhere,
                  },
                },
              },
              interaction: {
                include: {
                  objectives: { orderBy: { order: "asc" } },
                  rubricItems: { orderBy: { weight: "desc" } },
                },
              },
              descriptionDocument: true,
              progress: userId ? { where: { userId } } : undefined,
              scores: userId
                ? {
                    where: { userId },
                    orderBy: { updatedAt: "desc" },
                    take: 1,
                  }
                : undefined,
            },
          },
        },
      },
    },
  });

  if (!record) {
    return null;
  }

  const hasSceneContent = record.tasks.some((task) => task.scenes.length > 0);
  let phase: SimulationGenerationState["status"]["phase"] = "idle";

  if (record.name || record.description || record.goal) {
    phase = "session";
  }

  if (record.tasks.length > 0) {
    phase = "tasks";
  }

  if (hasSceneContent) {
    phase = "scenes";
  }

  let statusMessage: string | null = null;

  if (record.generationJob) {
    const persistedStatus = record.generationJob.status;
    const persistedPhase =
      record.generationJob.phase as SimulationGenerationState["status"]["phase"];

    if (persistedStatus === "completed") {
      phase = "completed";
    } else if (persistedStatus === "error") {
      phase = "error";
    } else if (persistedPhase !== "idle") {
      phase = persistedPhase;
    }

    statusMessage = record.generationJob.message ?? null;
  }

  return SimulationGenerationStateSchema.parse({
    session: {
      id: record.id,
      cluster: record.cluster ?? null,
      role: record.role ?? null,
      name: record.name ?? null,
      description: record.description ?? null,
      goal: record.goal ?? null,
      overallScore: record.overallScore ?? null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    },
    tasks: record.tasks.map((task) => {
      const scenes = task.scenes.map((scene) => {
        const baseScene = {
          id: scene.id,
          taskId: scene.taskId,
          type: scene.type,
          title: scene.title ?? null,
          description: scene.description ?? null,
          createdAt: scene.createdAt.toISOString(),
          updatedAt: scene.updatedAt.toISOString(),
          progress:
            scene.progress && scene.progress.length
              ? {
                  completed: scene.progress[0].completed ?? false,
                  completedAt: scene.progress[0].completedAt
                    ? scene.progress[0].completedAt.toISOString()
                    : null,
                }
              : null,
        };

        const choice = scene.choice
          ? (() => {
              const stageIdToExternal = new Map<string, string>();
              const optionIdToExternal = new Map<string, string>();

              const stages = scene.choice.stages.map((stage) => {
                stageIdToExternal.set(stage.id, stage.externalId);

                const options = stage.options.map((option) => {
                  optionIdToExternal.set(option.id, option.externalId);
                  return {
                    id: option.externalId,
                    label: option.label,
                    image: option.imageUrl ?? null,
                  };
                });

                const correctOptionIds =
                  stage.correctOptions
                    ?.map((entry) => {
                      const mapped = optionIdToExternal.get(entry.optionId);
                      if (mapped) {
                        return mapped;
                      }

                      if (entry.option?.externalId) {
                        return entry.option.externalId;
                      }

                      return null;
                    })
                    .filter((id): id is string => Boolean(id)) ?? [];

                return {
                  id: stage.externalId,
                  question: stage.question,
                  options,
                  allowUnsure: stage.allowUnsure ?? null,
                  mode:
                    stage.mode === SimulationChoiceStageMode.multi
                      ? "multi"
                      : "single",
                  correctOptionIds,
                };
              });

              const selectionMap = new Map<string, Set<string>>();
              for (const response of scene.choice.responses ?? []) {
                const stageExternalId = stageIdToExternal.get(response.stageId);
                if (!stageExternalId) {
                  continue;
                }

                let selectionSet = selectionMap.get(stageExternalId);
                if (!selectionSet) {
                  selectionSet = new Set<string>();
                  selectionMap.set(stageExternalId, selectionSet);
                }

                for (const selection of response.selections ?? []) {
                  const optionExternalId = optionIdToExternal.get(selection.optionId);
                  if (optionExternalId) {
                    selectionSet.add(optionExternalId);
                  }
                }
              }

              const selectionEntries = Array.from(selectionMap.entries()).map(
                ([stageExternalId, selections]) =>
                  [stageExternalId, Array.from(selections)] as const,
              );

              const stageSelectionRecord =
                selectionEntries.length > 0
                  ? (Object.fromEntries(selectionEntries) as Record<
                      string,
                      string[]
                    >)
                  : null;

              const stagesWithInitial = stages.map((stage) => {
                const initialSelections = stageSelectionRecord?.[stage.id] ?? [];
                return {
                  ...stage,
                  initialSelectedOptionIds: initialSelections,
                };
              });

              let stageOutcomeRecord:
                | Record<
                    string,
                    {
                      isCorrect: boolean;
                      correctOptions: string[];
                      selectedOptionIds: string[];
                    }
                  >
                | null = null;

              const latestScore = scene.scores?.[0];
              if (
                latestScore &&
                latestScore.breakdown &&
                typeof latestScore.breakdown === "object"
              ) {
                const breakdown = latestScore.breakdown as {
                  type?: string;
                  stages?: Array<{
                    stageId?: string;
                    isCorrect?: boolean;
                    correctOptions?: string[];
                    selectedOptionIds?: string[];
                  }>;
                };

                if (breakdown.type === "choice" && Array.isArray(breakdown.stages)) {
                  const entries = breakdown.stages
                    .map((stage) => {
                      if (!stage.stageId) {
                        return null;
                      }

                      return [
                        stage.stageId,
                        {
                          isCorrect: Boolean(stage.isCorrect),
                          correctOptions: Array.isArray(stage.correctOptions)
                            ? stage.correctOptions
                            : [],
                          selectedOptionIds: Array.isArray(stage.selectedOptionIds)
                            ? stage.selectedOptionIds
                            : [],
                        },
                      ] as const;
                    })
                    .filter(
                      (
                        entry,
                      ): entry is readonly [
                        string,
                        {
                          isCorrect: boolean;
                          correctOptions: string[];
                          selectedOptionIds: string[];
                        },
                      ] => entry !== null,
                    );

                  if (entries.length > 0) {
                    stageOutcomeRecord = Object.fromEntries(entries);
                  }
                }
              }

              const stateFields: Record<string, unknown> = {};
              if (stageSelectionRecord) {
                stateFields.stageSelections = stageSelectionRecord;
              }

              if (stageOutcomeRecord) {
                stateFields.stageOutcomes = stageOutcomeRecord;
              }

              const state =
                Object.keys(stateFields).length > 0 ? stateFields : null;

              return {
                id: scene.choice.id,
                sceneId: scene.choice.sceneId,
                createdAt: scene.choice.createdAt.toISOString(),
                updatedAt: scene.choice.updatedAt.toISOString(),
                helpTip: scene.choice.helpTip ?? null,
                content: {
                  helpTip: scene.choice.helpTip ?? null,
                  stages: stagesWithInitial,
                },
                state,
              };
            })()
          : null;

        const classify = scene.classify
          ? (() => {
              const binsOrdered = scene.classify.bins
                .slice()
                .sort((left, right) => left.order - right.order);

              const binIdToExternal = new Map(
                binsOrdered.map((bin) => [bin.id, bin.externalId]),
              );

              const itemsOrdered = scene.classify.items
                .slice()
                .sort(
                  (left, right) =>
                    left.createdAt.getTime() - right.createdAt.getTime() ||
                    left.id.localeCompare(right.id),
                );

              const itemIdToExternal = new Map(
                itemsOrdered.map((item) => [item.id, item.externalId]),
              );

              const placementEntries = (scene.classify.placements ?? [])
                .map((placement) => {
                  const itemExternalId = itemIdToExternal.get(placement.itemId);
                  if (!itemExternalId) {
                    return null;
                  }

                  const binExternalId = placement.binId
                    ? binIdToExternal.get(placement.binId) ?? null
                    : placement.binId === null
                      ? null
                      : null;

                  return [itemExternalId, binExternalId] as const;
                })
                .filter(
                  (entry): entry is readonly [string, string | null] =>
                    entry !== null,
                );

              const placementRecord =
                placementEntries.length > 0
                  ? (Object.fromEntries(placementEntries) as Record<
                      string,
                      string | null
                    >)
                  : null;

              const bins = binsOrdered.map((bin) => ({
                id: bin.externalId,
                name: bin.name,
                description: bin.description ?? null,
                color: bin.color ?? null,
                bgColor: bin.bgColor ?? null,
                borderColor: bin.borderColor ?? null,
              }));

              const items = itemsOrdered.map((item) => {
                let correctBinExternalId: string | null = null;
                if (item.correctBinId) {
                  correctBinExternalId =
                    binIdToExternal.get(item.correctBinId) ?? null;
                }

                return {
                  id: item.externalId,
                  name: item.name,
                  image: item.imageUrl ?? null,
                  binId: correctBinExternalId,
                };
              });

              let labels: {
                itemsHeading: string | null;
                submitTitle: string | null;
                emptyStateMessage: string | null;
              } | null = null;

              if (
                scene.classify.itemsHeading ||
                scene.classify.submitTitle ||
                scene.classify.emptyStateMessage
              ) {
                labels = {
                  itemsHeading: scene.classify.itemsHeading ?? null,
                  submitTitle: scene.classify.submitTitle ?? null,
                  emptyStateMessage: scene.classify.emptyStateMessage ?? null,
                };
              }

              const state =
                placementRecord !== null ? { placements: placementRecord } : null;

              return {
                id: scene.classify.id,
                sceneId: scene.classify.sceneId,
                createdAt: scene.classify.createdAt.toISOString(),
                updatedAt: scene.classify.updatedAt.toISOString(),
                helpTip: scene.classify.helpTip ?? null,
                content: {
                  helpTip: scene.classify.helpTip ?? null,
                  labels,
                  bins,
                  items,
                },
                state,
              };
            })()
          : null;

        const interaction = scene.interaction
          ? (() => {
              const objectives = scene.interaction.objectives.map(
                (objective, index) => {
                  const fallbackLabel = `Objective ${index + 1}`;
                  const safeLabel =
                    typeof objective.label === "string" &&
                    objective.label.trim().length > 0
                      ? objective.label.trim()
                      : fallbackLabel;

                  return {
                    id: objective.id ?? ensureObjectiveId(safeLabel, index),
                    label: safeLabel,
                    description:
                      typeof objective.description === "string" &&
                      objective.description.trim().length > 0
                        ? objective.description
                        : null,
                    completionSignal:
                      typeof objective.completionSignal === "string" &&
                      objective.completionSignal.trim().length > 0
                        ? objective.completionSignal.trim()
                        : ensureObjectiveCompletionSignal(safeLabel, index),
                  };
                },
              );

              if (objectives.length === 0) {
                objectives.push({
                  id: ensureObjectiveId("conduct-conversation", 0),
                  label: "Guide the conversation to completion",
                  description: null,
                  completionSignal: ensureObjectiveCompletionSignal(
                    "conduct-conversation",
                    0,
                  ),
                });
              }

              const rubric: Array<{
                id: string | null;
                key: string;
                weight: number;
                description: string;
              }> = scene.interaction.rubricItems.map((item, index) => {
                const fallbackKey = `criterion_${index + 1}`;
                const key =
                  typeof item.key === "string" && item.key.trim().length > 0
                    ? item.key.trim()
                    : fallbackKey;
                const description =
                  typeof item.description === "string" &&
                  item.description.trim().length > 0
                    ? item.description
                    : `Assess performance for ${key.replace(/_/g, " ")}.`;

                return {
                  id: item.id ?? null,
                  key,
                  weight: item.weight > 0 ? item.weight : 1,
                  description,
                };
              });

              if (rubric.length === 0) {
                objectives.forEach((objective, index) => {
                  const derivedKey =
                    objective.label
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "_")
                      .replace(/^_+|_+$/g, "") || `criterion_${index + 1}`;

                  rubric.push({
                    id: null,
                    key: derivedKey,
                    weight: 1,
                    description: `Evaluate progress toward "${objective.label}".`,
                  });
                });
              }

              return {
                id: scene.interaction.id,
                sceneId: scene.interaction.sceneId,
                createdAt: scene.interaction.createdAt.toISOString(),
                updatedAt: scene.interaction.updatedAt.toISOString(),
                content: {
                  persona: {
                    name: scene.interaction.personaName,
                    role: scene.interaction.personaRole ?? null,
                    style: scene.interaction.personaStyle ?? null,
                    voice:
                      scene.interaction.voiceId ||
                      scene.interaction.voiceModelId
                      ? {
                          voiceId: scene.interaction.voiceId ?? null,
                          modelId: scene.interaction.voiceModelId ?? null,
                          cadence: null,
                          energy: null,
                        }
                      : null,
                  },
                  briefing: {
                    opening: scene.interaction.briefingOpening,
                    summary: scene.interaction.briefingSummary ?? null,
                    setting: scene.interaction.briefingSetting ?? null,
                  },
                  objectives,
                  rubric,
                  rubricMeta: { count: rubric.length },
                  limits: {
                    maxTurns: scene.interaction.maxTurns,
                    maxDurationSec: scene.interaction.maxDurationSec,
                  },
                  readingLevel: scene.interaction.readingLevel ?? null,
                  difficulty: scene.interaction.difficulty ?? null,
                },
              };
            })()
          : null;

        const descriptionDocument = scene.descriptionDocument
          ? {
              id: scene.descriptionDocument.id,
              sceneId: scene.descriptionDocument.sceneId,
              createdAt: scene.descriptionDocument.createdAt.toISOString(),
              updatedAt: scene.descriptionDocument.updatedAt.toISOString(),
              markdown: scene.descriptionDocument.markdown ?? null,
            }
          : null;

        return {
          ...baseScene,
          choice,
          classify,
          interaction,
          descriptionDocument,
        };
      });

      return {
        id: task.id,
        sessionId: task.sessionId,
        name: task.name ?? null,
        description: task.description ?? null,
        goal: task.goal ?? null,
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
        scenes,
      };
    }),
    status: {
      phase,
      message: statusMessage,
    },
  });
}
