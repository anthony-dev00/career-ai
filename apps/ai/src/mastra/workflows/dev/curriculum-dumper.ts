/**
 * Dev workflow: Curriculum Dumper
 *
 * Multi-step shape:
 *   1. load-lessons      — query DB once, fan out one item per lesson
 *   2. dump-one-lesson   — foreach (concurrency 4): materialize plate +
 *                          write JSON to disk
 *   3. summarize         — aggregate per-lesson results into a single
 *                          batch report
 *
 * Pure: each step that needs the DB builds its own PrismaClient from the
 * `databaseUrl` carried through the step output schemas. No shared mutable
 * client between steps.
 *
 * Output path:
 *   `<outputDir>/<familySlug>/grade-<grade>/<cadence>/unit-<U>-week-<W>-lesson-<L>.json`
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { init } from "@mastra/inngest";
import { PrismaClient, materializeDoc } from "@thorneai/db";
import { inngest } from "../../inngest";

export const CURRICULUM_DUMPER_WORKFLOW_ID = "dev-curriculum-dumper";

const inputSchema = z.object({
  databaseUrl: z.string().url(),
  familySlug: z.string(),
  grade: z.number().int().min(0).max(12),
  outputDir: z.string().describe(
    "Absolute path on the worker host where JSON artifacts will be written. " +
      "Directory is created if it doesn't exist.",
  ),
  onlyLessonId: z.string().optional(),
  concurrency: z.number().int().min(1).max(16).default(4),
});

const dumpItemSchema = z.object({
  databaseUrl: z.string().url(),
  outputDir: z.string(),
  lesson: z.object({
    id: z.string(),
    docId: z.string().nullable(),
    title: z.string(),
    objective: z.string().nullable(),
    reflectionPrompt: z.string().nullable(),
    vocabulary: z.array(z.string()),
    teksCode: z.string().nullable(),
    teksObjective: z.string().nullable(),
    durationMinutes: z.number().int(),
    videoDurationMinutes: z.number().int(),
    version: z.number().int(),
    grade: z.number().int(),
    order: z.number().int(),
    weekNumber: z.number().int(),
    unitOrder: z.number().int(),
    unitToolType: z.string().nullable(),
    templateSlug: z.string(),
    templateFamilySlug: z.string(),
    templateDaysPerWeek: z.number().int(),
    templateIddMode: z.boolean(),
  }),
});

const dumpResultSchema = z.object({
  lessonId: z.string(),
  status: z.enum(["written", "skipped", "error"]),
  filepath: z.string().nullable(),
  nodeCount: z.number().int().nullable(),
  error: z.string().nullable(),
});

const outputSchema = z.object({
  scannedLessons: z.number().int(),
  written: z.number().int(),
  skipped: z.number().int(),
  errors: z.array(z.object({ lessonId: z.string(), error: z.string() })),
  files: z.array(z.string()),
});

const { createWorkflow, createStep } = init(inngest);

// -----------------------------------------------------------------------------
// Step 1: load lesson rows and fan out one dump item per row.
// -----------------------------------------------------------------------------
const loadLessonsStep = createStep({
  id: "load-lessons",
  inputSchema,
  outputSchema: z.object({
    items: z.array(dumpItemSchema),
  }),
  execute: async ({ inputData, writer }) => {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: inputData.databaseUrl }),
    });
    try {
      const rows = await prisma.curriculumLesson.findMany({
        where: {
          grade: inputData.grade,
          week: {
            unit: { template: { familySlug: inputData.familySlug } },
          },
          ...(inputData.onlyLessonId ? { id: inputData.onlyLessonId } : {}),
        },
        include: {
          week: { include: { unit: { include: { template: true } } } },
        },
        orderBy: [
          { week: { unit: { order: "asc" } } },
          { week: { weekNumber: "asc" } },
          { order: "asc" },
        ],
      });

      const items = rows.map((lesson) => ({
        databaseUrl: inputData.databaseUrl,
        outputDir: inputData.outputDir,
        lesson: {
          id: lesson.id,
          docId: lesson.docId,
          title: lesson.title,
          objective: lesson.objective,
          reflectionPrompt: lesson.reflectionPrompt,
          vocabulary: lesson.vocabulary,
          teksCode: lesson.teksCode,
          teksObjective: lesson.teksObjective,
          durationMinutes: lesson.durationMinutes,
          videoDurationMinutes: lesson.videoDurationMinutes,
          version: lesson.version,
          grade: lesson.grade,
          order: lesson.order,
          weekNumber: lesson.week.weekNumber,
          unitOrder: lesson.week.unit.order,
          unitToolType: lesson.week.unit.toolType ?? null,
          templateSlug: lesson.week.unit.template.slug,
          templateFamilySlug: lesson.week.unit.template.familySlug,
          templateDaysPerWeek: lesson.week.unit.template.daysPerWeek,
          templateIddMode: lesson.week.unit.template.iddMode,
        },
      }));

      await writer.write({
        type: "status",
        message: `Loaded ${items.length} lessons for ${inputData.familySlug} grade ${inputData.grade}`,
      });

      return { items };
    } finally {
      await prisma.$disconnect();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 2 (foreach body): materialize one lesson + write its JSON file.
// -----------------------------------------------------------------------------
const dumpOneLessonStep = createStep({
  id: "dump-one-lesson",
  inputSchema: dumpItemSchema,
  outputSchema: dumpResultSchema,
  execute: async ({ inputData, writer }) => {
    const { lesson, databaseUrl, outputDir } = inputData;

    if (!lesson.docId) {
      await writer.write({
        type: "status",
        message: `[${lesson.id}] skipped — no docId`,
      });
      return {
        lessonId: lesson.id,
        status: "skipped" as const,
        filepath: null,
        nodeCount: null,
        error: null,
      };
    }

    const { PrismaPg } = await import("@prisma/adapter-pg");
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
    });
    try {
      const plate = (await materializeDoc(lesson.docId, undefined, prisma)) as unknown[];

      const cadence = lesson.templateIddMode
        ? `${lesson.templateDaysPerWeek}-days-idd`
        : `${lesson.templateDaysPerWeek}-days`;
      const dir = path.join(
        outputDir,
        lesson.templateFamilySlug,
        `grade-${lesson.grade}`,
        cadence,
      );
      fs.mkdirSync(dir, { recursive: true });
      const filename = `unit-${lesson.unitOrder}-week-${lesson.weekNumber}-lesson-${lesson.order}.json`;
      const filepath = path.join(dir, filename);

      const artifact = {
        metadata: {
          templateSlug: lesson.templateSlug,
          familySlug: lesson.templateFamilySlug,
          daysPerWeek: lesson.templateDaysPerWeek,
          iddMode: lesson.templateIddMode,
          grade: lesson.grade,
          version: lesson.version,
          unit: lesson.unitOrder,
          week: lesson.weekNumber,
          lesson: lesson.order,
          title: lesson.title,
          objective: lesson.objective,
          reflectionPrompt: lesson.reflectionPrompt,
          vocabulary: lesson.vocabulary,
          teksCode: lesson.teksCode,
          teksObjective: lesson.teksObjective,
          toolType: lesson.unitToolType,
          durationMinutes: lesson.durationMinutes,
          videoDurationMinutes: lesson.videoDurationMinutes,
          dumpedAt: new Date().toISOString(),
        },
        instructionContent: plate,
      };

      fs.writeFileSync(filepath, JSON.stringify(artifact, null, 2));

      await writer.write({
        type: "status",
        message: `[${lesson.id}] → ${filepath} (${plate.length} nodes)`,
      });

      return {
        lessonId: lesson.id,
        status: "written" as const,
        filepath,
        nodeCount: plate.length,
        error: null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await writer.write({
        type: "status",
        message: `[${lesson.id}] FAILED: ${message}`,
      });
      return {
        lessonId: lesson.id,
        status: "error" as const,
        filepath: null,
        nodeCount: null,
        error: message,
      };
    } finally {
      await prisma.$disconnect();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 3: aggregate per-lesson results into a single batch report.
// -----------------------------------------------------------------------------
const summarizeStep = createStep({
  id: "summarize",
  inputSchema: z.array(dumpResultSchema),
  outputSchema,
  execute: async ({ inputData, writer }) => {
    const results = inputData;
    const scannedLessons = results.length;
    const written = results.filter((r) => r.status === "written").length;
    const skipped = results.filter((r) => r.status === "skipped").length;
    const errors = results
      .filter((r) => r.status === "error" && r.error)
      .map((r) => ({ lessonId: r.lessonId, error: r.error ?? "" }));
    const files = results
      .filter((r) => r.status === "written" && r.filepath)
      .map((r) => r.filepath ?? "");

    await writer.write({
      type: "status",
      message: `Done. scanned=${scannedLessons} written=${written} skipped=${skipped} errors=${errors.length}`,
    });

    return { scannedLessons, written, skipped, errors, files };
  },
});

export const curriculumDumperWorkflow = createWorkflow({
  id: CURRICULUM_DUMPER_WORKFLOW_ID,
  inputSchema,
  outputSchema,
})
  .then(loadLessonsStep)
  .map(async ({ inputData }) => inputData.items)
  .foreach(dumpOneLessonStep, { concurrency: 4 })
  .then(summarizeStep)
  .commit();
