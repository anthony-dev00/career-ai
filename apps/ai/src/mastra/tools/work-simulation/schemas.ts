import { z } from "zod";

import { MAX_TASKS } from "../../lib/work-simulation/generation/constants";
import {
  interactionContentInputSchema,
} from "../../lib/work-simulation/generation/interaction-content";
import {
  ClassifySceneBinSchema,
  ChoiceSceneContentSchema,
} from "../../lib/work-simulation/types/tasks";
import {
  MarkdownSchema as DescriptionMarkdownSchema,
} from "../../lib/work-simulation/types/description-scene";

const filterValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

const pdfFilterEntrySchema = z.object({
  key: z.string(),
  value: filterValueSchema,
}).strict();

export const sessionMetadataInput = z.object({
  name: z.string(),
  description: z.string(),
  goal: z.string(),
}).strict();

const taskInputSchema = z.object({
  reference: z.string(),
  name: z.string(),
  description: z.string(),
  goal: z.string(),
}).strict();

export const createTasksInput = z.object({
  tasks: z.array(taskInputSchema),
}).strict();

export const choiceSceneInput = z.object({
  taskReference: z.string().nullable(),
  taskId: z.string().nullable(),
  sceneReference: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  content: ChoiceSceneContentSchema,
}).strict();

const classifyItemInputSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  imageQuery: z.string().nullable(),
  binId: z.string(),
}).strict();

const classifyContentInputSchema = z
  .object({
    helpTip: z.string().nullable(),
    labels: z
      .object({
        itemsHeading: z.string().nullable(),
        submitTitle: z.string().nullable(),
        emptyStateMessage: z.string().nullable(),
      })
      .strict()
      .nullable(),
    bins: z.array(ClassifySceneBinSchema),
    items: z.array(classifyItemInputSchema),
    autoPopulateImages: z.boolean().nullable(),
  })
  .strict()
  .superRefine((content, ctx) => {
    const binIds = new Set(content.bins.map((bin) => bin.id));

    content.items.forEach((item, index) => {
      if (binIds.has(item.binId)) {
        return;
      }

      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["items", index, "binId"],
        message: "Each item must reference a valid bin id.",
      });
    });
  });

export const classifySceneInput = z.object({
  taskReference: z.string().nullable(),
  taskId: z.string().nullable(),
  sceneReference: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  content: classifyContentInputSchema,
}).strict();

export const interactionSceneInput = z.object({
  taskReference: z.string().nullable(),
  taskId: z.string().nullable(),
  sceneReference: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  content: interactionContentInputSchema,
}).strict();

export const descriptionSceneInput = z.object({
  taskReference: z.string().nullable(),
  taskId: z.string().nullable(),
  sceneReference: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  markdown: DescriptionMarkdownSchema,
}).strict();

export const describeRoleContextInput = z.object({
  cluster: z.string().nullable(),
  role: z.string().nullable(),
  topK: z.number().int().nullable(),
}).strict();

export const pdfSearchInput = z.object({
  query: z.string(),
  topK: z.number().int().nullable(),
  namespace: z.string().nullable(),
  filter: z.array(pdfFilterEntrySchema).nullable(),
}).strict();

export const imageSearchInput = z.object({
  queries: z.array(z.string()),
  topK: z.number().int().nullable(),
}).strict();

export const voiceoverInput = z.object({
  text: z.string(),
  voiceId: z.string().nullable(),
  modelId: z.string().nullable(),
}).strict();

export const listVoicesInput = z.object({
  limit: z.number().int().nullable(),
  includeLegacy: z.boolean().nullable(),
}).strict();

export const evaluateStructureInput = z.object({
  focus: z.string().nullable(),
}).strict();

export const completeSimulationInput = z.object({
  summary: z.string().nullable(),
}).strict();

export type CreateTasksInput = z.infer<typeof createTasksInput>;
export type ChoiceSceneInput = z.infer<typeof choiceSceneInput>;
export type ClassifySceneInput = z.infer<typeof classifySceneInput>;
export type InteractionSceneInput = z.infer<typeof interactionSceneInput>;
export type DescriptionSceneInput = z.infer<typeof descriptionSceneInput>;
