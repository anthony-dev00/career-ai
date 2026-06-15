/**
 * Dev workflow: Curriculum Images Migrator
 *
 * Multi-step shape:
 *   1. load-lessons-with-images  — query DB, materialize each plate, collect
 *                                   image (lessonId, url, objectKey) triples
 *   2. copy-one-image            — foreach (concurrency 8): download object
 *                                   from source R2, upload to target R2
 *   3. group-results-by-lesson   — bucket per-image results back by lessonId
 *                                   so we know which lessons need a plate
 *                                   rewrite
 *   4. rewrite-one-lesson        — foreach (concurrency 4): pull current
 *                                   plate again, swap urls in-place, append
 *                                   a YJS update via appendPlateUpdate
 *   5. summarize                 — aggregate everything into one report
 *
 * Pure: each step builds its own PrismaClient and S3Client(s) from the
 * connection strings in the input/output payload. No clients survive
 * across steps.
 */
import { z } from "zod";
import { init } from "@mastra/inngest";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  PrismaClient,
  appendPlateUpdate,
  materializeDoc,
} from "@thorneai/db";
import { inngest } from "../../inngest";

export const CURRICULUM_IMAGES_MIGRATOR_WORKFLOW_ID =
  "dev-curriculum-images-migrator";

const inputSchema = z.object({
  // DB scope
  databaseUrl: z.string().url(),
  familySlug: z.string(),
  grade: z.number().int().min(0).max(12),

  // Source R2
  sourceBucket: z.string(),
  sourceAccessKeyId: z.string(),
  sourceSecretAccessKey: z.string(),
  sourceEndpoint: z.string().url(),
  sourcePublicUrlPrefix: z.string().describe(
    "Public base URL prefix used in plate img.url values for the source. " +
      "Used to extract object keys (everything after this prefix is the key).",
  ),

  // Target R2
  targetBucket: z.string(),
  targetAccessKeyId: z.string(),
  targetSecretAccessKey: z.string(),
  targetEndpoint: z.string().url(),
  targetPublicUrlPrefix: z.string().describe(
    "Public base URL prefix to use when rewriting plate img.url values.",
  ),

  // Behavior
  dryRun: z.boolean().default(false),
  authorIdForUpdate: z.string().optional(),
  imageConcurrency: z.number().int().min(1).max(32).default(8),
  rewriteConcurrency: z.number().int().min(1).max(16).default(4),
});

const imageDescriptorSchema = z.object({
  lessonId: z.string(),
  objectKey: z.string(),
  sourceUrl: z.string(),
  targetUrl: z.string(),
});

const copyItemSchema = z.object({
  sourceBucket: z.string(),
  sourceAccessKeyId: z.string(),
  sourceSecretAccessKey: z.string(),
  sourceEndpoint: z.string().url(),
  targetBucket: z.string(),
  targetAccessKeyId: z.string(),
  targetSecretAccessKey: z.string(),
  targetEndpoint: z.string().url(),
  dryRun: z.boolean(),
  image: imageDescriptorSchema,
});

const copyResultSchema = z.object({
  lessonId: z.string(),
  objectKey: z.string(),
  status: z.enum(["copied", "dry-run", "error"]),
  bytes: z.number().int().nullable(),
  error: z.string().nullable(),
});

const rewriteItemSchema = z.object({
  databaseUrl: z.string().url(),
  authorIdForUpdate: z.string().optional(),
  sourcePublicUrlPrefix: z.string(),
  targetPublicUrlPrefix: z.string(),
  lessonId: z.string(),
  docId: z.string(),
  // Object keys that were successfully copied for this lesson. The rewrite
  // step only swaps urls whose key is in this set, so a failed image copy
  // never produces a dead url in the plate.
  copiedObjectKeys: z.array(z.string()),
});

const rewriteResultSchema = z.object({
  lessonId: z.string(),
  status: z.enum(["updated", "skipped", "error"]),
  imagesRewritten: z.number().int(),
  error: z.string().nullable(),
});

const outputSchema = z.object({
  scannedLessons: z.number().int(),
  lessonsWithImages: z.number().int(),
  imagesCopied: z.number().int(),
  imagesDryRun: z.number().int(),
  imagesFailed: z.number().int(),
  lessonsUpdated: z.number().int(),
  failures: z.array(z.object({ where: z.string(), error: z.string() })),
});

const { createWorkflow, createStep } = init(inngest);

// -----------------------------------------------------------------------------
// Step 1: scan lessons + their plates, emit per-image work items + per-lesson
// rewrite items in one pass.
// -----------------------------------------------------------------------------
const loadLessonsWithImagesStep = createStep({
  id: "load-lessons-with-images",
  inputSchema,
  outputSchema: z.object({
    scannedLessons: z.number().int(),
    lessonsWithImages: z.number().int(),
    dryRun: z.boolean(),
    copyItems: z.array(copyItemSchema),
    rewriteSeeds: z.array(
      z.object({
        databaseUrl: z.string().url(),
        authorIdForUpdate: z.string().optional(),
        sourcePublicUrlPrefix: z.string(),
        targetPublicUrlPrefix: z.string(),
        lessonId: z.string(),
        docId: z.string(),
        objectKeys: z.array(z.string()),
      }),
    ),
    rewriteConcurrency: z.number().int(),
  }),
  execute: async ({ inputData, writer }) => {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: inputData.databaseUrl }),
    });
    const sourcePrefix = inputData.sourcePublicUrlPrefix.replace(/\/+$/, "");
    const targetPrefix = inputData.targetPublicUrlPrefix.replace(/\/+$/, "");
    const copyItems: z.infer<typeof copyItemSchema>[] = [];
    const rewriteSeeds: {
      databaseUrl: string;
      authorIdForUpdate?: string;
      sourcePublicUrlPrefix: string;
      targetPublicUrlPrefix: string;
      lessonId: string;
      docId: string;
      objectKeys: string[];
    }[] = [];
    let scannedLessons = 0;
    let lessonsWithImages = 0;

    try {
      const lessons = await prisma.curriculumLesson.findMany({
        where: {
          grade: inputData.grade,
          week: {
            unit: { template: { familySlug: inputData.familySlug } },
          },
        },
        select: { id: true, docId: true },
      });

      for (const lesson of lessons) {
        scannedLessons++;
        if (!lesson.docId) continue;

        let plate: unknown[];
        try {
          plate = (await materializeDoc(lesson.docId, undefined, prisma)) as unknown[];
        } catch {
          continue;
        }
        if (!Array.isArray(plate)) continue;

        const lessonKeys: string[] = [];
        const walk = (node: unknown): void => {
          if (!node || typeof node !== "object") return;
          const n = node as { type?: string; url?: unknown; children?: unknown[] };
          if (
            (n.type === "img" || n.type === "image") &&
            typeof n.url === "string" &&
            n.url.startsWith(sourcePrefix)
          ) {
            const key = n.url.slice(sourcePrefix.length).replace(/^\/+/, "");
            if (key) lessonKeys.push(key);
          }
          if (Array.isArray(n.children)) for (const c of n.children) walk(c);
        };
        for (const root of plate) walk(root);

        if (lessonKeys.length === 0) continue;
        lessonsWithImages++;

        for (const key of lessonKeys) {
          copyItems.push({
            sourceBucket: inputData.sourceBucket,
            sourceAccessKeyId: inputData.sourceAccessKeyId,
            sourceSecretAccessKey: inputData.sourceSecretAccessKey,
            sourceEndpoint: inputData.sourceEndpoint,
            targetBucket: inputData.targetBucket,
            targetAccessKeyId: inputData.targetAccessKeyId,
            targetSecretAccessKey: inputData.targetSecretAccessKey,
            targetEndpoint: inputData.targetEndpoint,
            dryRun: inputData.dryRun,
            image: {
              lessonId: lesson.id,
              objectKey: key,
              sourceUrl: `${sourcePrefix}/${key}`,
              targetUrl: `${targetPrefix}/${key}`,
            },
          });
        }

        rewriteSeeds.push({
          databaseUrl: inputData.databaseUrl,
          authorIdForUpdate: inputData.authorIdForUpdate,
          sourcePublicUrlPrefix: sourcePrefix,
          targetPublicUrlPrefix: targetPrefix,
          lessonId: lesson.id,
          docId: lesson.docId,
          objectKeys: lessonKeys,
        });
      }

      await writer.write({
        type: "status",
        message: `Scanned ${scannedLessons} lessons → ${lessonsWithImages} with images → ${copyItems.length} image copies queued`,
      });

      return {
        scannedLessons,
        lessonsWithImages,
        dryRun: inputData.dryRun,
        copyItems,
        rewriteSeeds,
        rewriteConcurrency: inputData.rewriteConcurrency,
      };
    } finally {
      await prisma.$disconnect();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 2 (foreach body): copy a single object from source R2 to target R2.
// -----------------------------------------------------------------------------
const copyOneImageStep = createStep({
  id: "copy-one-image",
  inputSchema: copyItemSchema,
  outputSchema: copyResultSchema,
  execute: async ({ inputData, writer }) => {
    const sourceClient = new S3Client({
      endpoint: inputData.sourceEndpoint,
      region: "auto",
      credentials: {
        accessKeyId: inputData.sourceAccessKeyId,
        secretAccessKey: inputData.sourceSecretAccessKey,
      },
    });
    const targetClient = new S3Client({
      endpoint: inputData.targetEndpoint,
      region: "auto",
      credentials: {
        accessKeyId: inputData.targetAccessKeyId,
        secretAccessKey: inputData.targetSecretAccessKey,
      },
    });

    try {
      const get = await sourceClient.send(
        new GetObjectCommand({
          Bucket: inputData.sourceBucket,
          Key: inputData.image.objectKey,
        }),
      );
      if (!get.Body) throw new Error("empty body from source");
      const body = new Uint8Array(await get.Body.transformToByteArray());
      const contentType = get.ContentType ?? undefined;

      if (inputData.dryRun) {
        await writer.write({
          type: "status",
          message: `[dry-run] ${inputData.image.objectKey} (${body.byteLength} bytes)`,
        });
        return {
          lessonId: inputData.image.lessonId,
          objectKey: inputData.image.objectKey,
          status: "dry-run" as const,
          bytes: body.byteLength,
          error: null,
        };
      }

      await targetClient.send(
        new PutObjectCommand({
          Bucket: inputData.targetBucket,
          Key: inputData.image.objectKey,
          Body: body,
          ContentType: contentType,
        }),
      );

      await writer.write({
        type: "status",
        message: `${inputData.image.objectKey} → target (${body.byteLength} bytes)`,
      });
      return {
        lessonId: inputData.image.lessonId,
        objectKey: inputData.image.objectKey,
        status: "copied" as const,
        bytes: body.byteLength,
        error: null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        lessonId: inputData.image.lessonId,
        objectKey: inputData.image.objectKey,
        status: "error" as const,
        bytes: null,
        error: message,
      };
    } finally {
      sourceClient.destroy();
      targetClient.destroy();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 3: regroup per-image results back by lessonId so the rewrite step
// knows which keys are safe to swap (only successfully-copied ones).
// -----------------------------------------------------------------------------
const groupResultsByLessonStep = createStep({
  id: "group-results-by-lesson",
  inputSchema: z.object({
    rewriteSeeds: z.array(
      z.object({
        databaseUrl: z.string().url(),
        authorIdForUpdate: z.string().optional(),
        sourcePublicUrlPrefix: z.string(),
        targetPublicUrlPrefix: z.string(),
        lessonId: z.string(),
        docId: z.string(),
        objectKeys: z.array(z.string()),
      }),
    ),
    rewriteConcurrency: z.number().int(),
    dryRun: z.boolean(),
    copyResults: z.array(copyResultSchema),
    scannedLessons: z.number().int(),
    lessonsWithImages: z.number().int(),
  }),
  outputSchema: z.object({
    rewriteItems: z.array(rewriteItemSchema),
    rewriteConcurrency: z.number().int(),
    dryRun: z.boolean(),
    copyResults: z.array(copyResultSchema),
    scannedLessons: z.number().int(),
    lessonsWithImages: z.number().int(),
  }),
  execute: async ({ inputData, writer }) => {
    const copiedByLesson = new Map<string, Set<string>>();
    for (const r of inputData.copyResults) {
      if (r.status !== "copied") continue;
      let set = copiedByLesson.get(r.lessonId);
      if (!set) {
        set = new Set();
        copiedByLesson.set(r.lessonId, set);
      }
      set.add(r.objectKey);
    }

    const rewriteItems = inputData.rewriteSeeds
      .map((seed) => {
        const copied = copiedByLesson.get(seed.lessonId) ?? new Set();
        const copiedObjectKeys = seed.objectKeys.filter((k) => copied.has(k));
        return {
          databaseUrl: seed.databaseUrl,
          authorIdForUpdate: seed.authorIdForUpdate,
          sourcePublicUrlPrefix: seed.sourcePublicUrlPrefix,
          targetPublicUrlPrefix: seed.targetPublicUrlPrefix,
          lessonId: seed.lessonId,
          docId: seed.docId,
          copiedObjectKeys,
        };
      })
      .filter((item) => item.copiedObjectKeys.length > 0);

    await writer.write({
      type: "status",
      message: `${rewriteItems.length} lessons have copied images; queued for plate rewrite`,
    });

    return {
      rewriteItems,
      rewriteConcurrency: inputData.rewriteConcurrency,
      dryRun: inputData.dryRun,
      copyResults: inputData.copyResults,
      scannedLessons: inputData.scannedLessons,
      lessonsWithImages: inputData.lessonsWithImages,
    };
  },
});

// -----------------------------------------------------------------------------
// Step 4 (foreach body): pull current plate again, swap urls for the keys
// that copied successfully, append a YJS update.
// -----------------------------------------------------------------------------
const rewriteOneLessonStep = createStep({
  id: "rewrite-one-lesson",
  inputSchema: rewriteItemSchema,
  outputSchema: rewriteResultSchema,
  execute: async ({ inputData, writer }) => {
    const {
      databaseUrl,
      authorIdForUpdate,
      sourcePublicUrlPrefix,
      targetPublicUrlPrefix,
      lessonId,
      docId,
      copiedObjectKeys,
    } = inputData;

    const { PrismaPg } = await import("@prisma/adapter-pg");
    const prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
    });
    try {
      const plate = (await materializeDoc(docId, undefined, prisma)) as unknown[];
      if (!Array.isArray(plate)) {
        return { lessonId, status: "skipped" as const, imagesRewritten: 0, error: null };
      }

      const sourcePrefix = sourcePublicUrlPrefix.replace(/\/+$/, "");
      const targetPrefix = targetPublicUrlPrefix.replace(/\/+$/, "");
      const allowedKeys = new Set(copiedObjectKeys);

      let imagesRewritten = 0;
      const walk = (node: unknown): void => {
        if (!node || typeof node !== "object") return;
        const n = node as { type?: string; url?: unknown; children?: unknown[] };
        if (
          (n.type === "img" || n.type === "image") &&
          typeof n.url === "string" &&
          n.url.startsWith(sourcePrefix)
        ) {
          const key = n.url.slice(sourcePrefix.length).replace(/^\/+/, "");
          if (allowedKeys.has(key)) {
            (n as { url: string }).url = `${targetPrefix}/${key}`;
            imagesRewritten++;
          }
        }
        if (Array.isArray(n.children)) for (const c of n.children) walk(c);
      };
      for (const root of plate) walk(root);

      if (imagesRewritten === 0) {
        return { lessonId, status: "skipped" as const, imagesRewritten: 0, error: null };
      }

      await appendPlateUpdate(
        {
          docId,
          plate,
          kind: "AI_WHOLESALE",
          summary: `dev/images-migrator:${lessonId}`,
          authorId: authorIdForUpdate,
        },
        prisma,
      );

      await writer.write({
        type: "status",
        message: `[${lessonId}] rewrote ${imagesRewritten} image urls`,
      });

      return { lessonId, status: "updated" as const, imagesRewritten, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { lessonId, status: "error" as const, imagesRewritten: 0, error: message };
    } finally {
      await prisma.$disconnect();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 5: aggregate copy + rewrite results into a single batch report.
// -----------------------------------------------------------------------------
const summarizeStep = createStep({
  id: "summarize",
  inputSchema: z.object({
    scannedLessons: z.number().int(),
    lessonsWithImages: z.number().int(),
    copyResults: z.array(copyResultSchema),
    rewriteResults: z.array(rewriteResultSchema),
  }),
  outputSchema,
  execute: async ({ inputData, writer }) => {
    const imagesCopied = inputData.copyResults.filter((r) => r.status === "copied").length;
    const imagesDryRun = inputData.copyResults.filter((r) => r.status === "dry-run").length;
    const imagesFailed = inputData.copyResults.filter((r) => r.status === "error").length;
    const lessonsUpdated = inputData.rewriteResults.filter((r) => r.status === "updated").length;

    const failures: { where: string; error: string }[] = [];
    for (const r of inputData.copyResults) {
      if (r.status === "error" && r.error) {
        failures.push({ where: `copy ${r.objectKey} (lesson ${r.lessonId})`, error: r.error });
      }
    }
    for (const r of inputData.rewriteResults) {
      if (r.status === "error" && r.error) {
        failures.push({ where: `rewrite ${r.lessonId}`, error: r.error });
      }
    }

    await writer.write({
      type: "status",
      message: `Done. lessons=${inputData.scannedLessons} withImages=${inputData.lessonsWithImages} copied=${imagesCopied} dryRun=${imagesDryRun} failed=${imagesFailed} updated=${lessonsUpdated}`,
    });

    return {
      scannedLessons: inputData.scannedLessons,
      lessonsWithImages: inputData.lessonsWithImages,
      imagesCopied,
      imagesDryRun,
      imagesFailed,
      lessonsUpdated,
      failures,
    };
  },
});

// -----------------------------------------------------------------------------
// Wire up. Pure linear pipeline with two foreach fan-outs.
// -----------------------------------------------------------------------------
export const curriculumImagesMigratorWorkflow = createWorkflow({
  id: CURRICULUM_IMAGES_MIGRATOR_WORKFLOW_ID,
  inputSchema,
  outputSchema,
})
  .then(loadLessonsWithImagesStep)
  // Fan out per-image copy. Carry the rest of the state forward via .map so
  // the next sync step can stitch results back together.
  .map(async ({ inputData }) => ({
    items: inputData.copyItems,
    rewriteSeeds: inputData.rewriteSeeds,
    rewriteConcurrency: inputData.rewriteConcurrency,
    dryRun: inputData.dryRun,
    scannedLessons: inputData.scannedLessons,
    lessonsWithImages: inputData.lessonsWithImages,
  }))
  // Foreach can only consume an array, so wrap the array side and re-merge
  // the carried context inside the group step via getStepResult.
  .map(async ({ inputData }) => inputData.items)
  .foreach(copyOneImageStep, { concurrency: 8 })
  // The map below reattaches the carried context (loaded from the
  // load-lessons-with-images step) to the foreach array result, producing
  // the input shape group-results-by-lesson expects.
  .map(async ({ inputData, getStepResult }) => {
    const initial = getStepResult(loadLessonsWithImagesStep);
    return {
      rewriteSeeds: initial.rewriteSeeds,
      rewriteConcurrency: initial.rewriteConcurrency,
      dryRun: initial.dryRun,
      copyResults: inputData,
      scannedLessons: initial.scannedLessons,
      lessonsWithImages: initial.lessonsWithImages,
    };
  })
  .then(groupResultsByLessonStep)
  // Fan out per-lesson rewrite. Carry copyResults + counts forward through
  // the same getStepResult trick.
  .map(async ({ inputData }) => inputData.rewriteItems)
  .foreach(rewriteOneLessonStep, { concurrency: 4 })
  .map(async ({ inputData, getStepResult }) => {
    const groupResult = getStepResult(groupResultsByLessonStep);
    return {
      scannedLessons: groupResult.scannedLessons,
      lessonsWithImages: groupResult.lessonsWithImages,
      copyResults: groupResult.copyResults,
      rewriteResults: inputData,
    };
  })
  .then(summarizeStep)
  .commit();
