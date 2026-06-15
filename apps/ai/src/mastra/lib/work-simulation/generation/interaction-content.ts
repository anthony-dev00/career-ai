import { z } from "zod";

import { INTERACTION_TURN_LIMIT } from "./constants";
import {
  ensureObjectiveCompletionSignal,
  ensureObjectiveId,
  slugify,
} from "./utils";
import { InteractionSceneContentSchema } from "../types/tasks";

const interactionVoiceSchema = z
  .object({
    voiceId: z.string(),
    modelId: z.string(),
    cadence: z.string(),
    energy: z.string(),
  })
  .strict();

const interactionPersonaSchema = z
  .object({
    name: z.string(),
    role: z.string(),
    style: z.string(),
    voice: interactionVoiceSchema,
  })
  .strict();

const interactionBriefingSchema = z
  .object({
    opening: z.string(),
    summary: z.string(),
    setting: z.string(),
  })
  .strict();

const interactionObjectiveSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      completionSignal: z.string(),
    })
    .strict(),
]);

const interactionRubricSchema = z.union([
  z.string(),
  z
    .object({
      id: z.string(),
      key: z.string(),
      name: z.string(),
      label: z.string(),
      weight: z.number(),
      description: z.string(),
    })
    .strict(),
]);

const interactionLimitsSchema = z
  .object({
    maxTurns: z.number().int().positive(),
    maxDurationSec: z.number().int().positive(),
  })
  .strict();

export const interactionContentInputSchema = z
  .object({
    persona: interactionPersonaSchema,
    briefing: interactionBriefingSchema,
    objectives: z.array(interactionObjectiveSchema),
    rubric: z.array(interactionRubricSchema),
    limits: interactionLimitsSchema,
    readingLevel: z.string(),
    difficulty: z.string(),
  })
  .strict();

export function getDefaultInteractionLimits() {
  const configuredMaxTurns = Number.parseInt(
    process.env.INTERACTION_DEFAULT_MAX_TURNS ?? `${INTERACTION_TURN_LIMIT}`,
    10,
  );

  let defaultMaxTurns = INTERACTION_TURN_LIMIT;
  if (Number.isFinite(configuredMaxTurns)) {
    defaultMaxTurns = Math.min(
      Math.max(configuredMaxTurns, 1),
      INTERACTION_TURN_LIMIT,
    );
  }

  const defaultMaxDurationSec = Number.parseInt(
    process.env.INTERACTION_DEFAULT_MAX_DURATION_SEC ?? "480",
    10,
  );

  return {
    defaultMaxTurns,
    defaultMaxDurationSec,
  };
}

export function normalizeInteractionContent(
  raw: z.infer<typeof interactionContentInputSchema>,
  options: {
    defaultMaxTurns: number;
    defaultMaxDurationSec: number;
  },
) {
  const personaRaw = raw.persona;
  const briefingRaw = raw.briefing;

  const objectivesRaw = raw.objectives;
  const objectives = objectivesRaw.map((entry, index) => {
    if (typeof entry === "string") {
      return {
        id: ensureObjectiveId(entry, index),
        label: entry,
        description: null,
        completionSignal: ensureObjectiveCompletionSignal(entry, index),
      };
    }

    const fallbackLabel = `Objective ${index + 1}`;
    const label =
      typeof entry.label === "string" && entry.label.trim().length > 0
        ? entry.label.trim()
        : fallbackLabel;
    const description =
      typeof entry.description === "string" && entry.description.trim().length > 0
        ? entry.description.trim()
        : null;

    let completionSignal: string;
    if (
      typeof entry.completionSignal === "string" &&
      entry.completionSignal.trim().length > 0
    ) {
      completionSignal = entry.completionSignal.trim();
    } else {
      completionSignal = ensureObjectiveCompletionSignal(label, index);
    }

    return {
      id:
        typeof entry.id === "string" && entry.id.trim().length > 0
          ? entry.id.trim()
          : ensureObjectiveId(label, index),
      label,
      description,
      completionSignal,
    };
  });

  let safeObjectives = objectives;
  if (safeObjectives.length === 0) {
    let fallbackLabel = "Guide the conversation to completion";
    if (
      typeof briefingRaw.opening === "string" &&
      briefingRaw.opening.trim().length > 0
    ) {
      fallbackLabel = briefingRaw.opening.trim();
    }

    safeObjectives = [
      {
        id: ensureObjectiveId("conduct-conversation", 0),
        label: fallbackLabel,
        description: null,
        completionSignal: ensureObjectiveCompletionSignal(
          "conduct-conversation",
          0,
        ),
      },
    ];
  }

  const rubricRaw = raw.rubric;
  const rubric = rubricRaw
    .map((entry, index) => {
      if (!entry) {
        return null;
      }

      if (typeof entry === "string") {
        const keyBase = slugify(entry) || `criterion-${index + 1}`;
        return {
          id: `${keyBase}-${index}`,
          key: keyBase.replace(/-+/g, "_"),
          weight: 1,
          description: entry,
        };
      }

      const fallbackLabel = `criterion-${index + 1}`;
      const label = String(
        entry.key ?? entry.name ?? entry.label ?? fallbackLabel,
      );
      const keyBase = slugify(label).replace(/-+/g, "_") || fallbackLabel;

      let weight = 1;
      if (typeof entry.weight === "number" && entry.weight > 0) {
        weight = Math.max(1, Math.round(entry.weight));
      }

      const description = String(
        entry.description ?? entry.label ?? `Assess performance for ${label}`,
      );

      return {
        id:
          typeof entry.id === "string" && entry.id.trim().length > 0
            ? entry.id.trim()
            : `${slugify(label)}-${index}`,
        key: keyBase,
        weight,
        description,
      };
    })
    .filter(
      (
        item,
      ): item is {
        id: string;
        key: string;
        weight: number;
        description: string;
      } => item !== null,
    );

  if (rubric.length === 0) {
    safeObjectives.forEach((objective, index) => {
      const key = slugify(objective.label).replace(/-+/g, "_");
      rubric.push({
        id: `${key || "criterion"}-${index}`,
        key: key || `criterion_${index + 1}`,
        weight: 1,
        description: `Evaluate progress toward "${objective.label}".`,
      });
    });
  }

  let resolvedVoiceId: string | null = null;
  if (
    typeof personaRaw.voice.voiceId === "string" &&
    personaRaw.voice.voiceId.trim().length > 0
  ) {
    resolvedVoiceId = personaRaw.voice.voiceId.trim();
  }

  let resolvedModelId: string | null = null;
  if (
    typeof personaRaw.voice.modelId === "string" &&
    personaRaw.voice.modelId.trim().length > 0
  ) {
    resolvedModelId = personaRaw.voice.modelId.trim();
  }

  let personaName = "Conversation Partner";
  if (
    typeof personaRaw.name === "string" &&
    personaRaw.name.trim().length > 0
  ) {
    personaName = personaRaw.name;
  }

  let personaRole: string | null = null;
  if (
    typeof personaRaw.role === "string" &&
    personaRaw.role.trim().length > 0
  ) {
    personaRole = personaRaw.role.trim();
  }

  let personaStyle: string | null = null;
  if (
    typeof personaRaw.style === "string" &&
    personaRaw.style.trim().length > 0
  ) {
    personaStyle = personaRaw.style.trim();
  }

  let voice:
    | {
        voiceId: string | null;
        modelId: string | null;
        cadence: string | null;
        energy: string | null;
      }
    | null = null;

  if (resolvedVoiceId || resolvedModelId) {
    voice = {
      voiceId: resolvedVoiceId,
      modelId: resolvedModelId,
      cadence:
        typeof personaRaw.voice.cadence === "string" &&
        personaRaw.voice.cadence.trim().length > 0
          ? personaRaw.voice.cadence.trim()
          : null,
      energy:
        typeof personaRaw.voice.energy === "string" &&
        personaRaw.voice.energy.trim().length > 0
          ? personaRaw.voice.energy.trim()
          : null,
    };
  }

  let briefingOpening = "Support the learner through this interaction.";
  if (
    typeof briefingRaw.opening === "string" &&
    briefingRaw.opening.trim().length > 0
  ) {
    briefingOpening = briefingRaw.opening.trim();
  }

  const limits = {
    maxTurns: options.defaultMaxTurns,
    maxDurationSec: options.defaultMaxDurationSec,
  };

  if (typeof raw.limits.maxTurns === "number" && raw.limits.maxTurns > 0) {
    limits.maxTurns = Math.min(
      Math.round(raw.limits.maxTurns),
      options.defaultMaxTurns,
    );
  }

  if (
    typeof raw.limits.maxDurationSec === "number" &&
    raw.limits.maxDurationSec > 0
  ) {
    limits.maxDurationSec = Math.round(raw.limits.maxDurationSec);
  }

  let readingLevel: string | null = null;
  if (typeof raw.readingLevel === "string" && raw.readingLevel.trim().length > 0) {
    readingLevel = raw.readingLevel.trim();
  }

  let difficulty: string | null = null;
  if (typeof raw.difficulty === "string" && raw.difficulty.trim().length > 0) {
    difficulty = raw.difficulty.trim();
  }

  return InteractionSceneContentSchema.parse({
    persona: {
      name: personaName,
      role: personaRole,
      style: personaStyle,
      voice,
    },
    briefing: {
      opening: briefingOpening,
      summary:
        typeof briefingRaw.summary === "string" &&
        briefingRaw.summary.trim().length > 0
          ? briefingRaw.summary.trim()
          : null,
      setting:
        typeof briefingRaw.setting === "string" &&
        briefingRaw.setting.trim().length > 0
          ? briefingRaw.setting.trim()
          : null,
    },
    objectives: safeObjectives,
    rubric,
    rubricMeta: {
      count: rubric.length,
    },
    limits,
    readingLevel,
    difficulty,
  });
}
