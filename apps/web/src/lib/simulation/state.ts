import { SimulationChoiceStageMode } from "@thorneai/db";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  SimulationGenerationStateSchema,
  type SimulationGenerationState,
} from "@/types/simulations/session";
import {
  ChoiceSceneContentSchema,
  ClassifySceneContentSchema,
  InteractionSceneContentSchema,
} from "@/types/simulations/tasks";
import {
  ensureObjectiveCompletionSignal,
  ensureObjectiveId,
} from "@/lib/simulation/generation/utils";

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
              progress: userId
                ? {
                  where: { userId },
                }
                : undefined,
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
    const persistedPhase = record.generationJob.phase as SimulationGenerationState["status"]["phase"];

    if (persistedStatus === "completed") {
      phase = "completed";
    } else if (persistedStatus === "error") {
      phase = "error";
    } else if (persistedPhase !== "idle") {
      phase = persistedPhase;
    }

    statusMessage = record.generationJob.message ?? null;
  }

  const candidateState = {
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
          progress: scene.progress && scene.progress.length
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
                    if (
                      entry.option &&
                      typeof entry.option.externalId === "string"
                    ) {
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
              if (!stageExternalId) continue;
              let selectionSet = selectionMap.get(stageExternalId);
              if (!selectionSet) {
                selectionSet = new Set<string>();
                selectionMap.set(stageExternalId, selectionSet);
              }
              for (const selection of response.selections ?? []) {
                const optionExternalId = optionIdToExternal.get(
                  selection.optionId,
                );
                if (optionExternalId) {
                  selectionSet.add(optionExternalId);
                }
              }
            }

            const selectionEntries = Array.from(selectionMap.entries()).map(
              ([stageExternalId, selections]) => [
                stageExternalId,
                Array.from(selections),
              ] as const,
            );

            type StageSelectionRecord = Record<string, string[]>;
            const stageSelectionRecord =
              selectionEntries.length > 0
                ? (Object.fromEntries(
                  selectionEntries,
                ) as StageSelectionRecord)
                : null;

            const stagesWithInitial = stages.map((stage) => {
              const initialSelections =
                stageSelectionRecord?.[stage.id] ?? undefined;
              return initialSelections && initialSelections.length
                ? {
                  ...stage,
                  initialSelectedOptionIds: initialSelections,
                }
                : stage;
            });

            type StageOutcomeRecord = Record<
              string,
              {
                isCorrect: boolean;
                correctOptions: string[];
                selectedOptionIds: string[];
              }
            >;
            let stageOutcomeRecord: StageOutcomeRecord | null = null;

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
              if (
                breakdown?.type === "choice" &&
                Array.isArray(breakdown.stages)
              ) {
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
                if (entries.length) {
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
              .sort((a, b) => a.order - b.order);

            const binIdToExternal = new Map(
              binsOrdered.map((bin) => [bin.id, bin.externalId]),
            );

            const itemsOrdered = scene.classify.items
              .slice()
              .sort(
                (a, b) =>
                  a.createdAt.getTime() - b.createdAt.getTime() ||
                  a.id.localeCompare(b.id),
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

            type PlacementRecord = Record<string, string | null>;
            const placementRecord =
              placementEntries.length > 0
                ? (Object.fromEntries(
                  placementEntries,
                ) as PlacementRecord)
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
              const correctBinExternalId = (() => {
                if (!item.correctBinId) {
                  return null;
                }
                return binIdToExternal.get(item.correctBinId) ?? null;
              })();
              return {
                id: item.externalId,
                name: item.name,
                image: item.imageUrl ?? null,
                binId: correctBinExternalId,
              };
            });

            const labels =
              scene.classify.itemsHeading ||
                scene.classify.submitTitle ||
                scene.classify.emptyStateMessage
                ? {
                  itemsHeading:
                    scene.classify.itemsHeading ?? null,
                  submitTitle:
                    scene.classify.submitTitle ?? null,
                  emptyStateMessage:
                    scene.classify.emptyStateMessage ?? null,
                }
                : null;

            const state =
              placementRecord !== null
                ? { placements: placementRecord }
                : null;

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
            const rubricCount = scene.interaction.rubricItems.length;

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
                    scene.interaction.voiceId || scene.interaction.voiceModelId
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
                objectives: scene.interaction.objectives.map(
                  (objective, index) => {
                    const fallbackLabel = `Objective ${index + 1}`;
                    const safeLabel =
                      typeof objective.label === "string" &&
                        objective.label.trim().length
                        ? objective.label.trim()
                        : fallbackLabel;
                    return {
                      id: objective.id ?? ensureObjectiveId(safeLabel, index),
                      label: safeLabel,
                      description:
                        typeof objective.description === "string" &&
                          objective.description.trim().length
                          ? objective.description
                          : null,
                      completionSignal:
                        typeof objective.completionSignal === "string" &&
                          objective.completionSignal.trim().length
                          ? objective.completionSignal.trim()
                          : ensureObjectiveCompletionSignal(safeLabel, index),
                    };
                  },
                ),
                rubric: [],
                rubricMeta: rubricCount
                  ? {
                    count: rubricCount,
                  }
                  : undefined,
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
  };

  const parsed = SimulationGenerationStateSchema.safeParse(candidateState);
  if (parsed.success) {
    return parsed.data;
  }

  // Backward-compatible renderer fallback: if old/partial scene payloads no
  // longer satisfy strict content schemas, null out only that scene content.
  const candidateStateAny = candidateState as {
    tasks: Array<{
      scenes: Array<{
        choice?: { content?: unknown } | null;
        classify?: { content?: unknown } | null;
        interaction?: { content?: unknown } | null;
        [key: string]: unknown;
      }>;
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  };
  const sanitizedState: unknown = {
    ...candidateStateAny,
    tasks: candidateStateAny.tasks.map((task) => ({
      ...task,
      scenes: task.scenes.map((scene) => {
        let nextScene: typeof scene = scene;

        if (scene.choice?.content) {
          const choiceParsed = ChoiceSceneContentSchema.safeParse(
            scene.choice.content,
          );
          if (!choiceParsed.success) {
            nextScene = {
              ...nextScene,
              choice: {
                ...scene.choice,
                content: null,
              },
            } as typeof scene;
          }
        }

        if (scene.classify?.content) {
          const classifyParsed = ClassifySceneContentSchema.safeParse(
            scene.classify.content,
          );
          if (!classifyParsed.success) {
            nextScene = {
              ...nextScene,
              classify: {
                ...scene.classify,
                content: null,
              },
            } as typeof scene;
          }
        }

        if (scene.interaction?.content) {
          const interactionParsed = InteractionSceneContentSchema.safeParse(
            scene.interaction.content,
          );
          if (!interactionParsed.success) {
            nextScene = {
              ...nextScene,
              interaction: {
                ...scene.interaction,
                content: null,
              },
            } as typeof scene;
          }
        }

        return nextScene;
      }),
    })),
  };

  const sanitizedParsed = SimulationGenerationStateSchema.safeParse(
    sanitizedState,
  );
  if (sanitizedParsed.success) {
    return sanitizedParsed.data;
  }

  const minimalState: unknown = {
    ...candidateStateAny,
    tasks: candidateStateAny.tasks.map((task) => ({
      ...task,
      scenes: task.scenes.map((scene) => ({
        ...scene,
        choice: null,
        classify: null,
        interaction: null,
        descriptionDocument: null,
      })),
    })),
  };
  const minimalParsed = SimulationGenerationStateSchema.safeParse(minimalState);
  if (minimalParsed.success) {
    logger.error({
      sessionId,
      primaryIssues: parsed.error.issues.length,
      sanitizedIssues: sanitizedParsed.error.issues.length,
    }, "[loadSimulationState] Falling back to minimal scene payload after schema mismatch");
    return minimalParsed.data;
  }

  // Keep the original error surface for diagnostics if fallback was
  // insufficient.
  return SimulationGenerationStateSchema.parse(candidateState);
}
