import { z } from "zod";

import {
  ChoiceSceneContentSchema,
  ClassifySceneContentSchema,
  InteractionSceneContentSchema,
} from "@/types/simulations/tasks";
import { MarkdownSchema } from "@/types/simulations/description-scene";

const ReadyMadeSceneBaseSchema = z.object({
  title: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
});

export const ReadyMadeDescriptionSceneBlueprintSchema = ReadyMadeSceneBaseSchema.extend(
  {
    type: z.literal("DESCRIPTION"),
    markdown: MarkdownSchema,
  },
);

export const ReadyMadeChoiceSceneBlueprintSchema = ReadyMadeSceneBaseSchema.extend(
  {
    type: z.literal("CHOICE"),
    content: ChoiceSceneContentSchema,
  },
);

export const ReadyMadeClassifySceneBlueprintSchema =
  ReadyMadeSceneBaseSchema.extend({
    type: z.literal("CLASSIFY"),
    content: ClassifySceneContentSchema,
  });

export const ReadyMadeInteractionSceneBlueprintSchema =
  ReadyMadeSceneBaseSchema.extend({
    type: z.literal("INTERACTION"),
    content: InteractionSceneContentSchema,
  });

export const ReadyMadeSceneBlueprintSchema = z.discriminatedUnion("type", [
  ReadyMadeDescriptionSceneBlueprintSchema,
  ReadyMadeChoiceSceneBlueprintSchema,
  ReadyMadeClassifySceneBlueprintSchema,
  ReadyMadeInteractionSceneBlueprintSchema,
]);

export const ReadyMadeTaskBlueprintSchema = z.object({
  name: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  goal: z.string().nullable().default(null),
  scenes: z.array(ReadyMadeSceneBlueprintSchema).min(1),
});

export const ReadyMadeSessionBlueprintSchema = z.object({
  cluster: z.string().min(1),
  role: z.string().min(1),
  name: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  goal: z.string().nullable().default(null),
});

export const ReadyMadeWorkSimulationBlueprintSchema = z.object({
  session: ReadyMadeSessionBlueprintSchema,
  tasks: z.array(ReadyMadeTaskBlueprintSchema).min(1),
});

export type ReadyMadeSceneBlueprint = z.infer<typeof ReadyMadeSceneBlueprintSchema>;
export type ReadyMadeTaskBlueprint = z.infer<typeof ReadyMadeTaskBlueprintSchema>;
export type ReadyMadeSessionBlueprint = z.infer<
  typeof ReadyMadeSessionBlueprintSchema
>;
export type ReadyMadeWorkSimulationBlueprint = z.infer<
  typeof ReadyMadeWorkSimulationBlueprintSchema
>;

