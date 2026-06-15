import fs from "node:fs";
import { z } from "zod";
import { init } from "@mastra/inngest";
import { inngest } from "../../inngest";
import {
  CURRICULUM_GENERATOR_WORKFLOW_ID,
  RESOLVE_INPUT_STEP_ID,
  PREPARE_LESSONS_STEP_ID,
  FINALIZE_STEP_ID,
} from "./constants";
import {
  curriculumGeneratorInputSchema,
  curriculumGeneratorOutputSchema,
  prepareLessonsOutputSchema,
  lessonGenerationInputSchema,
  lessonWorkflowResultSchema,
} from "./schemas";
import { writeCurriculumEvent } from "./streaming";
import { curriculumLessonWorkflow } from "./lesson-workflow";
import { CURRICULUM_LESSON_WORKFLOW_CONCURRENCY } from "../../lib/curriculum/constants";
import { templateJsonPath } from "../../lib/curriculum/constants";
import type {
  CurriculumTemplateSeedData,
  LessonGenerationInput,
} from "../../lib/curriculum/types";
import {
  lessonArtifactExists,
  resolveNextVersion,
} from "../../lib/curriculum/persist-artifact";

const { createWorkflow, createStep } = init(inngest);

// ---- Step 1: Resolve input — load template JSON, filter units, resolve version ----
const resolveInputStep = createStep({
  id: RESOLVE_INPUT_STEP_ID,
  inputSchema: curriculumGeneratorInputSchema,
  outputSchema: z.object({
    templateSlug: z.string(),
    grade: z.number().int().min(6).max(12),
    version: z.number().int().positive(),
    force: z.boolean(),
    lessonCount: z.number().int(),
    templateData: z.unknown(),
    selectedUnitOrders: z.array(z.number().int()),
    familySlug: z.string(),
    daysPerWeek: z.number().int().min(2).max(6),
    iddMode: z.boolean(),
  }),
  execute: async ({ inputData, writer }) => {
    const templatePath = templateJsonPath(
      inputData.familySlug,
      inputData.daysPerWeek,
      inputData.iddMode,
    );

    if (!fs.existsSync(templatePath)) {
      throw new Error(
        `Template not found: ${inputData.templateSlug} (looked in ${templatePath})`,
      );
    }

    const raw = fs.readFileSync(templatePath, "utf-8");
    const templateData = JSON.parse(raw) as CurriculumTemplateSeedData;

    // Resolve version: explicit or auto-increment (family+grade+cadence scoped)
    // Must use V2 (4-arg) overload so it scans the correct directory:
    //   generated/{familySlug}/grade-{G}/{D}-days[-idd]/v{N}/
    const version =
      inputData.version ?? resolveNextVersion(
        inputData.familySlug,
        inputData.grade,
        inputData.daysPerWeek,
        inputData.iddMode,
      );

    // If no units specified, select all
    const selectedUnitOrders =
      inputData.unitOrders.length > 0
        ? inputData.unitOrders
        : templateData.units.map((u) => u.order);

    // Count total lessons in selected units
    const lessonCount = templateData.units
      .filter((u) => selectedUnitOrders.includes(u.order))
      .reduce(
        (sum, u) =>
          sum + u.weeks.reduce((wSum, w) => wSum + w.lessons.length, 0),
        0,
      );

    await writeCurriculumEvent(writer, {
      type: "curriculum_progress",
      templateSlug: inputData.templateSlug,
      total: lessonCount,
      generated: 0,
      skipped: 0,
      failed: 0,
      progressPercent: 0,
      message: `Loaded template "${templateData.curriculum.name}" Grade ${inputData.grade} v${version} — ${lessonCount} lessons in ${selectedUnitOrders.length} units`,
    });

    return {
      templateSlug: inputData.templateSlug,
      grade: inputData.grade,
      version,
      force: inputData.force,
      lessonCount,
      templateData: templateData as unknown,
      selectedUnitOrders,
      familySlug: inputData.familySlug,
      daysPerWeek: inputData.daysPerWeek,
      iddMode: inputData.iddMode,
    };
  },
});

// ---- Step 2: Flatten template into per-lesson inputs ----
const prepareLessonInputsStep = createStep({
  id: PREPARE_LESSONS_STEP_ID,
  inputSchema: z.object({
    templateSlug: z.string(),
    grade: z.number().int().min(6).max(12),
    version: z.number().int().positive(),
    force: z.boolean(),
    lessonCount: z.number().int(),
    templateData: z.unknown(),
    selectedUnitOrders: z.array(z.number().int()),
    familySlug: z.string(),
    daysPerWeek: z.number().int().min(2).max(6),
    iddMode: z.boolean(),
  }),
  outputSchema: prepareLessonsOutputSchema,
  execute: async ({ inputData, writer }) => {
    const template = inputData.templateData as CurriculumTemplateSeedData;
    const lessons: LessonGenerationInput[] = [];
    let skippedCount = 0;

    for (const unit of template.units) {
      if (!inputData.selectedUnitOrders.includes(unit.order)) continue;

      for (const week of unit.weeks) {
        for (const lesson of week.lessons) {
          const input: LessonGenerationInput = {
            templateSlug: inputData.templateSlug,
            grade: inputData.grade,
            version: inputData.version,
            unitOrder: unit.order,
            unitName: unit.name,
            weekNumber: week.weekNumber,
            weekTitle: week.title,
            lessonOrder: lesson.order,
            title: lesson.title,
            objective: lesson.objective,
            teksCode: lesson.teksCode,
            teksObjective: lesson.teksObjective,
            topic: lesson.topic,
            vocabulary: lesson.vocabulary,
            durationMinutes: lesson.durationMinutes ?? 60,
            reflectionPrompt:
              lesson.reflectionPrompt ??
              `What did you learn in this lesson about ${lesson.topic}?`,
            toolType: unit.toolType,
            force: inputData.force,
            familySlug: inputData.familySlug ?? "36-weeks",
            daysPerWeek: inputData.daysPerWeek ?? 2,
            iddMode: inputData.iddMode ?? false,
          };

          // Pre-check: skip existing unless force
          if (!inputData.force && lessonArtifactExists(input)) {
            skippedCount++;
            await writeCurriculumEvent(writer, {
              type: "curriculum_lesson_status",
              templateSlug: inputData.templateSlug,
              unit: unit.order,
              week: week.weekNumber,
              lesson: lesson.order,
              title: lesson.title,
              status: "skipped",
              message: "Already generated",
            });
            continue;
          }

          lessons.push(input);
        }
      }
    }

    await writeCurriculumEvent(writer, {
      type: "curriculum_progress",
      templateSlug: inputData.templateSlug,
      total: inputData.lessonCount,
      generated: 0,
      skipped: skippedCount,
      failed: 0,
      progressPercent: Math.round(
        (skippedCount / inputData.lessonCount) * 100,
      ),
      message: `v${inputData.version}: ${lessons.length} lessons to generate, ${skippedCount} already exist`,
    });

    return lessons;
  },
});

// ---- Step 3: Finalize — aggregate results ----
const finalizeStep = createStep({
  id: FINALIZE_STEP_ID,
  inputSchema: z.array(lessonWorkflowResultSchema),
  outputSchema: curriculumGeneratorOutputSchema,
  execute: async ({ inputData, getStepResult, writer }) => {
    const results = inputData;

    // Also get the resolve step to know the template slug + version
    const resolvedInput = getStepResult(RESOLVE_INPUT_STEP_ID) as {
      templateSlug: string;
      grade: number;
      version: number;
      lessonCount: number;
    };

    const generated = results.filter((r) => r.status === "generated").length;
    const failed = results.filter((r) => r.status === "error").length;
    const skipped = resolvedInput.lessonCount - results.length; // pre-skipped ones
    const errors = results
      .filter((r) => r.status === "error")
      .map((r) => ({
        unit: r.unitOrder,
        week: r.weekNumber,
        lesson: r.lessonOrder,
        error: r.error ?? "Unknown error",
      }));

    await writeCurriculumEvent(writer, {
      type: "curriculum_complete",
      templateSlug: resolvedInput.templateSlug,
      generated,
      skipped,
      failed,
      errors,
    });

    return {
      templateSlug: resolvedInput.templateSlug,
      grade: resolvedInput.grade,
      version: resolvedInput.version,
      totalLessons: resolvedInput.lessonCount,
      generated,
      skipped,
      failed,
      errors,
    };
  },
});

// ---- Compose the main workflow ----
export const curriculumGeneratorWorkflow = createWorkflow({
  id: CURRICULUM_GENERATOR_WORKFLOW_ID,
  inputSchema: curriculumGeneratorInputSchema,
  outputSchema: curriculumGeneratorOutputSchema,
  retryConfig: { attempts: 3, delay: 1000 },
})
  .then(resolveInputStep)
  .then(prepareLessonInputsStep)
  .foreach(curriculumLessonWorkflow, {
    concurrency: CURRICULUM_LESSON_WORKFLOW_CONCURRENCY,
  })
  .then(finalizeStep)
  .commit();

export { CURRICULUM_GENERATOR_WORKFLOW_ID };
