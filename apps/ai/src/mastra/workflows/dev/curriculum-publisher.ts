/**
 * Dev workflow: Curriculum Publisher
 *
 * Multi-step shape:
 *   1. load-lessons          — query DB once, fan out one item per lesson
 *   2. publish-one-lesson    — foreach (concurrency 4): materialize plate +
 *                              PUT JSON to R2
 *   3. summarize             — aggregate per-lesson results into a single
 *                              batch report
 *
 * Pure: each step that needs Prisma or S3 builds its own client from the
 * connection strings carried through the step input/output schemas. No
 * shared mutable clients.
 *
 * R2 key shape:
 *   `<keyPrefix>/<familySlug>/grade-<grade>/<cadence>/unit-<U>-week-<W>-lesson-<L>.json`
 */
import { z } from "zod";
import { init } from "@mastra/inngest";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { PrismaClient, materializeDoc } from "@thorneai/db";
import { inngest } from "../../inngest";

export const CURRICULUM_PUBLISHER_WORKFLOW_ID = "dev-curriculum-publisher";

const inputSchema = z.object({
  databaseUrl: z.string().url(),
  familySlug: z.string(),
  grade: z.number().int().min(0).max(12),

  bucket: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  endpoint: z.string().url(),
  keyPrefix: z
    .string()
    .default("curriculum")
    .describe("Object-key prefix; trailing slashes stripped."),

  onlyLessonId: z.string().optional(),
  dryRun: z.boolean().default(false),
  concurrency: z.number().int().min(1).max(16).default(4),
});

const publishItemSchema = z.object({
  databaseUrl: z.string().url(),
  bucket: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  endpoint: z.string().url(),
  keyPrefix: z.string(),
  dryRun: z.boolean(),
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

const publishResultSchema = z.object({
  lessonId: z.string(),
  status: z.enum(["published", "dry-run", "skipped", "error"]),
  key: z.string().nullable(),
  error: z.string().nullable(),
});

const outputSchema = z.object({
  scannedLessons: z.number().int(),
  published: z.number().int(),
  skipped: z.number().int(),
  errors: z.array(z.object({ lessonId: z.string(), error: z.string() })),
  keys: z.array(z.string()),
});

const { createWorkflow, createStep } = init(inngest);

// -----------------------------------------------------------------------------
// Step 1: load lesson rows and fan out one publish item per row.
// -----------------------------------------------------------------------------
const loadLessonsStep = createStep({
  id: "load-lessons",
  inputSchema,
  outputSchema: z.object({
    items: z.array(publishItemSchema),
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

      const prefix = inputData.keyPrefix.replace(/\/+$/, "");
      const items = rows.map((lesson) => ({
        databaseUrl: inputData.databaseUrl,
        bucket: inputData.bucket,
        accessKeyId: inputData.accessKeyId,
        secretAccessKey: inputData.secretAccessKey,
        endpoint: inputData.endpoint,
        keyPrefix: prefix,
        dryRun: inputData.dryRun,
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
        message: `Loaded ${items.length} lessons → r2://${inputData.bucket}/${prefix}`,
      });

      return { items };
    } finally {
      await prisma.$disconnect();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 2 (foreach body): materialize one lesson + upload its JSON to R2.
// -----------------------------------------------------------------------------
const publishOneLessonStep = createStep({
  id: "publish-one-lesson",
  inputSchema: publishItemSchema,
  outputSchema: publishResultSchema,
  execute: async ({ inputData, writer }) => {
    const { lesson, databaseUrl, bucket, accessKeyId, secretAccessKey, endpoint, keyPrefix, dryRun } = inputData;

    if (!lesson.docId) {
      await writer.write({
        type: "status",
        message: `[${lesson.id}] skipped — no docId`,
      });
      return { lessonId: lesson.id, status: "skipped" as const, key: null, error: null };
    }

    const { PrismaPg } = await import("@prisma/adapter-pg");
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
    });
    const r2 = new S3Client({
      endpoint,
      region: "auto",
      credentials: { accessKeyId, secretAccessKey },
    });

    try {
      const plate = (await materializeDoc(lesson.docId, undefined, prisma)) as unknown[];

      const cadence = lesson.templateIddMode
        ? `${lesson.templateDaysPerWeek}-days-idd`
        : `${lesson.templateDaysPerWeek}-days`;
      const filename = `unit-${lesson.unitOrder}-week-${lesson.weekNumber}-lesson-${lesson.order}.json`;
      const key = `${keyPrefix}/${lesson.templateFamilySlug}/grade-${lesson.grade}/${cadence}/${filename}`;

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
          publishedAt: new Date().toISOString(),
        },
        instructionContent: plate,
      };
      const body = Buffer.from(JSON.stringify(artifact, null, 2), "utf-8");

      if (dryRun) {
        await writer.write({
          type: "status",
          message: `[dry-run] [${lesson.id}] would PUT ${key} (${body.byteLength} bytes)`,
        });
        return { lessonId: lesson.id, status: "dry-run" as const, key, error: null };
      }

      await r2.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: "application/json",
        }),
      );

      await writer.write({
        type: "status",
        message: `[${lesson.id}] → ${key}`,
      });
      return { lessonId: lesson.id, status: "published" as const, key, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await writer.write({
        type: "status",
        message: `[${lesson.id}] FAILED: ${message}`,
      });
      return { lessonId: lesson.id, status: "error" as const, key: null, error: message };
    } finally {
      await prisma.$disconnect();
      r2.destroy();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 3: aggregate per-lesson results into a single batch report.
// -----------------------------------------------------------------------------
const summarizeStep = createStep({
  id: "summarize",
  inputSchema: z.array(publishResultSchema),
  outputSchema,
  execute: async ({ inputData, writer }) => {
    const results = inputData;
    const scannedLessons = results.length;
    const published = results.filter((r) => r.status === "published" || r.status === "dry-run").length;
    const skipped = results.filter((r) => r.status === "skipped").length;
    const errors = results
      .filter((r) => r.status === "error" && r.error)
      .map((r) => ({ lessonId: r.lessonId, error: r.error ?? "" }));
    const keys = results
      .filter((r) => (r.status === "published" || r.status === "dry-run") && r.key)
      .map((r) => r.key ?? "");

    await writer.write({
      type: "status",
      message: `Done. scanned=${scannedLessons} published=${published} skipped=${skipped} errors=${errors.length}`,
    });

    return { scannedLessons, published, skipped, errors, keys };
  },
});

export const curriculumPublisherWorkflow = createWorkflow({
  id: CURRICULUM_PUBLISHER_WORKFLOW_ID,
  inputSchema,
  outputSchema,
})
  .then(loadLessonsStep)
  .map(async ({ inputData }) => inputData.items)
  .foreach(publishOneLessonStep, { concurrency: 4 })
  .then(summarizeStep)
  .commit();
