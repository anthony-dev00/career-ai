import {
  ReadyMadeWorkSimulationStatus,
  SimulationChoiceStageMode,
  prisma,
  type Prisma,
} from "@thorneai/db";
import {
  ReadyMadeWorkSimulationBlueprintSchema,
  type ReadyMadeSceneBlueprint,
  type ReadyMadeWorkSimulationBlueprint,
} from "@thorneai/types/simulations";

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

export async function upsertReadyMadeWorkSimulationTemplate(options: {
  cluster: string;
  role: string;
  variantIndex?: number;
  name?: string | null;
  description?: string | null;
  goal?: string | null;
  hasImage?: boolean;
  imageUrl?: string | null;
  sourceModel?: string | null;
  blueprint: ReadyMadeWorkSimulationBlueprint;
  generatedAt?: Date | null;
  overwrite?: boolean;
}) {
  const {
    cluster,
    role,
    variantIndex = 1,
    name,
    description,
    goal,
    hasImage = false,
    imageUrl = null,
    sourceModel,
    generatedAt,
    overwrite = true,
  } = options;

  const blueprint = ReadyMadeWorkSimulationBlueprintSchema.parse(options.blueprint);
  const existing = await prisma.readyMadeWorkSimulation.findUnique({
    where: {
      cluster_role_variantIndex: {
        cluster,
        role,
        variantIndex,
      },
    },
  });

  if (existing && !overwrite) {
    return { status: "skipped" as const, record: existing };
  }

  const version = existing ? existing.version + 1 : 1;
  const now = generatedAt ?? new Date();
  const imageFields = {
    hasImage,
    imageUrl,
  } as Record<string, unknown>;

  const record = await prisma.$transaction(async (tx) => {
    const upserted = await tx.readyMadeWorkSimulation.upsert({
      where: {
        cluster_role_variantIndex: {
          cluster,
          role,
          variantIndex,
        },
      },
      create: {
        cluster,
        role,
        variantIndex,
        name: name ?? null,
        description: description ?? null,
        goal: goal ?? null,
        ...(imageFields as object),
        version,
        status: ReadyMadeWorkSimulationStatus.ACTIVE,
        sourceModel: sourceModel ?? null,
        blueprint: toJsonValue(blueprint),
        generatedAt: now,
      },
      update: {
        variantIndex,
        name: name ?? null,
        description: description ?? null,
        goal: goal ?? null,
        ...(imageFields as object),
        version,
        status: ReadyMadeWorkSimulationStatus.ACTIVE,
        sourceModel: sourceModel ?? null,
        blueprint: toJsonValue(blueprint),
        generatedAt: now,
      },
      select: { id: true },
    });

    const createdVersion = await tx.readyMadeWorkSimulationVersion.create({
      data: {
        readyMadeId: upserted.id,
        version,
        schemaVersion: 1,
        payload: toJsonValue(blueprint),
        sourceModel: sourceModel ?? null,
        generatedAt: now,
      },
      select: { id: true },
    });

    return tx.readyMadeWorkSimulation.update({
      where: { id: upserted.id },
      data: {
        currentVersionId: createdVersion.id,
      },
      include: {
        currentVersion: true,
      },
    });
  });

  return { status: existing ? ("updated" as const) : ("created" as const), record };
}

export async function exportReadyMadeWorkSimulationBlueprint(
  sessionId: string,
): Promise<ReadyMadeWorkSimulationBlueprint> {
  const session = await prisma.simulationSession.findUnique({
    where: { id: sessionId },
    include: {
      tasks: {
        orderBy: { createdAt: "asc" },
        include: {
          scenes: {
            orderBy: { createdAt: "asc" },
            include: {
              choice: {
                include: {
                  stages: {
                    orderBy: { order: "asc" },
                    include: {
                      options: true,
                      correctOptions: {
                        include: { option: true },
                      },
                    },
                  },
                },
              },
              classify: {
                include: {
                  bins: { orderBy: { order: "asc" } },
                  items: {
                    include: { correctBin: true },
                  },
                },
              },
              interaction: {
                include: {
                  objectives: { orderBy: { order: "asc" } },
                  rubricItems: { orderBy: { createdAt: "asc" } },
                },
              },
              descriptionDocument: true,
            },
          },
        },
      },
    },
  });

  if (!session) {
    throw new Error(`Simulation session not found: ${sessionId}`);
  }

  const blueprint = {
    session: {
      cluster: session.cluster ?? "",
      role: session.role ?? "",
      name: session.name ?? null,
      description: session.description ?? null,
      goal: session.goal ?? null,
    },
    tasks: session.tasks.map((task) => ({
      name: task.name ?? null,
      description: task.description ?? null,
      goal: task.goal ?? null,
      scenes: task.scenes.map((scene): ReadyMadeSceneBlueprint => {
        if (scene.descriptionDocument) {
          return {
            type: "DESCRIPTION",
            title: scene.title ?? null,
            description: scene.description ?? null,
            markdown: scene.descriptionDocument.markdown,
          };
        }

        if (scene.choice) {
          return {
            type: "CHOICE",
            title: scene.title ?? null,
            description: scene.description ?? null,
            content: {
              helpTip: scene.choice.helpTip ?? null,
              stages: scene.choice.stages.map((stage) => {
                const options = [...stage.options].sort((a, b) => {
                  const timeDelta = a.createdAt.getTime() - b.createdAt.getTime();
                  if (timeDelta !== 0) return timeDelta;
                  return a.id.localeCompare(b.id);
                });

                return {
                  id: stage.externalId,
                  question: stage.question,
                  allowUnsure: stage.allowUnsure ?? false,
                  mode:
                    stage.mode === SimulationChoiceStageMode.multi
                      ? "multi"
                      : "single",
                  options: options.map((option) => ({
                    id: option.externalId,
                    label: option.label,
                    image: option.imageUrl ?? null,
                  })),
                  correctOptionIds: stage.correctOptions
                    .map((entry) => entry.option?.externalId ?? null)
                    .filter((id): id is string => Boolean(id)),
                  initialSelectedOptionIds: [],
                };
              }),
            },
          };
        }

        if (scene.classify) {
          const binsOrdered = [...scene.classify.bins].sort((a, b) => a.order - b.order);
          const binIdToExternal = new Map(
            binsOrdered.map((bin) => [bin.id, bin.externalId]),
          );
          const itemsOrdered = [...scene.classify.items].sort((a, b) => {
            const timeDelta = a.createdAt.getTime() - b.createdAt.getTime();
            if (timeDelta !== 0) return timeDelta;
            return a.id.localeCompare(b.id);
          });

          return {
            type: "CLASSIFY",
            title: scene.title ?? null,
            description: scene.description ?? null,
            content: {
              helpTip: scene.classify.helpTip ?? null,
              labels:
                scene.classify.itemsHeading ||
                scene.classify.submitTitle ||
                scene.classify.emptyStateMessage
                  ? {
                      itemsHeading: scene.classify.itemsHeading ?? null,
                      submitTitle: scene.classify.submitTitle ?? null,
                      emptyStateMessage: scene.classify.emptyStateMessage ?? null,
                    }
                  : null,
              bins: binsOrdered.map((bin) => ({
                id: bin.externalId,
                name: bin.name,
                description: bin.description ?? null,
                color: bin.color ?? null,
                bgColor: bin.bgColor ?? null,
                borderColor: bin.borderColor ?? null,
              })),
              items: itemsOrdered.map((item) => ({
                id: item.externalId,
                name: item.name,
                image: item.imageUrl ?? null,
                binId: item.correctBinId
                  ? (binIdToExternal.get(item.correctBinId) ?? null)
                  : null,
              })),
            },
          };
        }

        if (scene.interaction) {
          return {
            type: "INTERACTION",
            title: scene.title ?? null,
            description: scene.description ?? null,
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
              objectives: scene.interaction.objectives.map((objective) => ({
                id: null,
                label: objective.label,
                description: objective.description ?? null,
                completionSignal: objective.completionSignal ?? null,
              })),
              rubric: scene.interaction.rubricItems.map((item) => ({
                id: null,
                key: item.key,
                weight: item.weight,
                description: item.description,
              })),
              rubricMeta: { count: scene.interaction.rubricItems.length },
              limits: {
                maxTurns: scene.interaction.maxTurns,
                maxDurationSec: scene.interaction.maxDurationSec,
              },
              readingLevel: scene.interaction.readingLevel ?? null,
              difficulty: scene.interaction.difficulty ?? null,
            },
          };
        }

        throw new Error(
          `Scene ${scene.id} (${scene.type}) is missing content required for ready-made export.`,
        );
      }),
    })),
  };

  return ReadyMadeWorkSimulationBlueprintSchema.parse(blueprint);
}
