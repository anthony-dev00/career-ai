/**
 * Dev workflow: Curriculum Image Content-Type Fixer
 *
 * Why this exists
 * ---------------
 * Recraft V3's `vector_illustration/*` styles return SVG. fal.ai's CDN
 * serves those bytes back as `application/octet-stream`, and the old R2
 * uploader (pre-sniff fix) stored them with that octet-stream MIME under
 * a `.webp` key. Browsers refuse to render the result — `<img>` tags see
 * a non-image MIME and bail.
 *
 * This workflow walks a bucket prefix, downloads each object's leading
 * bytes, sniffs the magic, and:
 *   - If sniffed type doesn't match the stored Content-Type → re-PUTs the
 *     object with the correct Content-Type (via CopyObject self-copy +
 *     `MetadataDirective: REPLACE`).
 *   - If `--copy-to-extension` is set, ALSO copies the object to a new key
 *     with the canonical extension (e.g. `.../<hash>.webp` → `.../<hash>.svg`).
 *     Old key is left intact so existing plate references keep resolving
 *     until you separately rewrite them.
 *
 * Pure: all R2 credentials + bucket come from the input schema. The S3
 * client is built fresh inside the foreach step using those values. No
 * process.env reads, no shared singletons.
 *
 * Multi-step shape:
 *   1. list-objects-step          — list keys under the prefix
 *   2. fix-one-object-step        — foreach (concurrency 8): HEAD + GET head
 *                                    bytes, sniff, rewrite metadata
 *   3. summarize-step             — aggregate results
 */
import { z } from "zod";
import { init } from "@mastra/inngest";
import {
  S3Client,
  CopyObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { sniffImageType } from "../../lib/image-generation/r2";
import { inngest } from "../../inngest";

export const CURRICULUM_IMAGE_CONTENT_TYPE_FIXER_WORKFLOW_ID =
  "dev-curriculum-image-content-type-fixer";

const inputSchema = z.object({
  // R2
  bucket: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  endpoint: z.string().url(),
  prefix: z
    .string()
    .default("curriculum-images/")
    .describe(
      "Key prefix to scan. Default 'curriculum-images/'; pass an empty " +
        "string to scan the entire bucket.",
    ),
  // Behavior
  dryRun: z.boolean().default(false),
  copyToExtension: z
    .boolean()
    .default(false)
    .describe(
      "If true, also copy each mismatched object to a NEW key whose " +
        "extension matches the sniffed image type (e.g. .webp → .svg). " +
        "Old key is preserved — separate plate-rewrite needed to switch " +
        "consumers over. Default false: only the Content-Type metadata " +
        "is corrected; key stays the same.",
    ),
  concurrency: z.number().int().min(1).max(16).default(8),
});

const fixItemSchema = z.object({
  bucket: z.string(),
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  endpoint: z.string().url(),
  dryRun: z.boolean(),
  copyToExtension: z.boolean(),
  key: z.string(),
});

const fixResultSchema = z.object({
  key: z.string(),
  newKey: z.string().nullable(),
  storedContentType: z.string().nullable(),
  sniffedContentType: z.string().nullable(),
  action: z.enum([
    "ok",
    "metadata-rewritten",
    "metadata-rewritten-and-copied",
    "skipped-no-sniff",
    "skipped-dry-run",
    "error",
  ]),
  error: z.string().nullable(),
});

const outputSchema = z.object({
  scanned: z.number().int(),
  rewritten: z.number().int(),
  copied: z.number().int(),
  unchanged: z.number().int(),
  errors: z.array(z.object({ key: z.string(), error: z.string() })),
});

const { createWorkflow, createStep } = init(inngest);

// -----------------------------------------------------------------------------
// Step 1: list every key under the prefix using paginated ListObjectsV2.
// -----------------------------------------------------------------------------
const listObjectsStep = createStep({
  id: "list-objects",
  inputSchema,
  outputSchema: z.object({
    items: z.array(fixItemSchema),
  }),
  execute: async ({ inputData, writer }) => {
    const r2 = new S3Client({
      endpoint: inputData.endpoint,
      region: "auto",
      credentials: {
        accessKeyId: inputData.accessKeyId,
        secretAccessKey: inputData.secretAccessKey,
      },
    });
    try {
      const keys: string[] = [];
      let continuationToken: string | undefined = undefined;
      do {
        const out: {
          Contents?: { Key?: string }[];
          IsTruncated?: boolean;
          NextContinuationToken?: string;
        } = await r2.send(
          new ListObjectsV2Command({
            Bucket: inputData.bucket,
            Prefix: inputData.prefix || undefined,
            ContinuationToken: continuationToken,
            MaxKeys: 1000,
          }),
        );
        for (const o of out.Contents ?? []) {
          if (o.Key) keys.push(o.Key);
        }
        await writer.write({
          type: "status",
          message: `Listed ${keys.length} keys so far…`,
        });
        continuationToken = out.IsTruncated ? out.NextContinuationToken : undefined;
      } while (continuationToken);

      const items = keys.map((key) => ({
        bucket: inputData.bucket,
        accessKeyId: inputData.accessKeyId,
        secretAccessKey: inputData.secretAccessKey,
        endpoint: inputData.endpoint,
        dryRun: inputData.dryRun,
        copyToExtension: inputData.copyToExtension,
        key,
      }));

      await writer.write({
        type: "status",
        message: `Found ${items.length} objects under r2://${inputData.bucket}/${inputData.prefix}`,
      });
      return { items };
    } finally {
      r2.destroy();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 2 (foreach body): HEAD + 256-byte GET, sniff, rewrite metadata, maybe copy.
// -----------------------------------------------------------------------------
const fixOneObjectStep = createStep({
  id: "fix-one-object",
  inputSchema: fixItemSchema,
  outputSchema: fixResultSchema,
  execute: async ({ inputData, writer }) => {
    const r2 = new S3Client({
      endpoint: inputData.endpoint,
      region: "auto",
      credentials: {
        accessKeyId: inputData.accessKeyId,
        secretAccessKey: inputData.secretAccessKey,
      },
    });
    try {
      // HEAD first so we know what's currently stored — avoids reading the
      // whole body just to compare types when nothing's wrong.
      let storedContentType: string | null;
      try {
        const head: { ContentType?: string } = await r2.send(
          new HeadObjectCommand({ Bucket: inputData.bucket, Key: inputData.key }),
        );
        storedContentType = head.ContentType ?? null;
      } catch (err) {
        return {
          key: inputData.key,
          newKey: null,
          storedContentType: null,
          sniffedContentType: null,
          action: "error" as const,
          error: `HEAD failed: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      // Pull just the first 512 bytes — enough for every magic-byte
      // signature we sniff (longest is SVG via XML prolog scan @ 300).
      let bodyBytes: Uint8Array;
      try {
        const get: { Body?: { transformToByteArray?: () => Promise<Uint8Array> } } =
          await r2.send(
            new GetObjectCommand({
              Bucket: inputData.bucket,
              Key: inputData.key,
              Range: "bytes=0-511",
            }),
          );
        if (!get.Body?.transformToByteArray) {
          throw new Error("no Body.transformToByteArray on GET response");
        }
        bodyBytes = await get.Body.transformToByteArray();
      } catch (err) {
        return {
          key: inputData.key,
          newKey: null,
          storedContentType,
          sniffedContentType: null,
          action: "error" as const,
          error: `GET range failed: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      const sniffed = sniffImageType(bodyBytes);
      if (!sniffed) {
        return {
          key: inputData.key,
          newKey: null,
          storedContentType,
          sniffedContentType: null,
          action: "skipped-no-sniff" as const,
          error: null,
        };
      }

      // Already correct? Nothing to do.
      if (
        storedContentType === sniffed.mime &&
        inputData.key.endsWith(`.${sniffed.ext}`)
      ) {
        return {
          key: inputData.key,
          newKey: null,
          storedContentType,
          sniffedContentType: sniffed.mime,
          action: "ok" as const,
          error: null,
        };
      }

      if (inputData.dryRun) {
        await writer.write({
          type: "status",
          message: `[dry-run] would rewrite ${inputData.key} (stored=${storedContentType ?? "?"}, sniffed=${sniffed.mime})`,
        });
        return {
          key: inputData.key,
          newKey: inputData.copyToExtension
            ? inputData.key.replace(/\.[^./]+$/, `.${sniffed.ext}`)
            : null,
          storedContentType,
          sniffedContentType: sniffed.mime,
          action: "skipped-dry-run" as const,
          error: null,
        };
      }

      // CopyObject self-copy with MetadataDirective: REPLACE is the
      // documented way to update an object's Content-Type without
      // re-uploading the body. R2 supports it (S3-compatible).
      try {
        await r2.send(
          new CopyObjectCommand({
            Bucket: inputData.bucket,
            CopySource: `${inputData.bucket}/${encodeURIComponent(inputData.key)}`,
            Key: inputData.key,
            ContentType: sniffed.mime,
            MetadataDirective: "REPLACE",
            CacheControl: "private, max-age=31536000, immutable",
          }),
        );
      } catch (err) {
        return {
          key: inputData.key,
          newKey: null,
          storedContentType,
          sniffedContentType: sniffed.mime,
          action: "error" as const,
          error: `metadata rewrite failed: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      // Optionally copy to a new key with the canonical extension.
      let newKey: string | null = null;
      if (inputData.copyToExtension) {
        const candidate = inputData.key.replace(/\.[^./]+$/, `.${sniffed.ext}`);
        if (candidate !== inputData.key) {
          try {
            await r2.send(
              new CopyObjectCommand({
                Bucket: inputData.bucket,
                CopySource: `${inputData.bucket}/${encodeURIComponent(inputData.key)}`,
                Key: candidate,
                ContentType: sniffed.mime,
                MetadataDirective: "REPLACE",
                CacheControl: "private, max-age=31536000, immutable",
              }),
            );
            newKey = candidate;
          } catch (err) {
            return {
              key: inputData.key,
              newKey: null,
              storedContentType,
              sniffedContentType: sniffed.mime,
              action: "error" as const,
              error: `key copy to ${candidate} failed: ${err instanceof Error ? err.message : String(err)}`,
            };
          }
        }
      }

      await writer.write({
        type: "status",
        message: `${inputData.key} → ${sniffed.mime}${newKey ? ` + copied to ${newKey}` : ""}`,
      });
      return {
        key: inputData.key,
        newKey,
        storedContentType,
        sniffedContentType: sniffed.mime,
        action: newKey
          ? ("metadata-rewritten-and-copied" as const)
          : ("metadata-rewritten" as const),
        error: null,
      };
    } finally {
      r2.destroy();
    }
  },
});

// -----------------------------------------------------------------------------
// Step 3: aggregate per-object results.
// -----------------------------------------------------------------------------
const summarizeStep = createStep({
  id: "summarize",
  inputSchema: z.array(fixResultSchema),
  outputSchema,
  execute: async ({ inputData, writer }) => {
    const results = inputData;
    const scanned = results.length;
    const rewritten = results.filter(
      (r) =>
        r.action === "metadata-rewritten" ||
        r.action === "metadata-rewritten-and-copied",
    ).length;
    const copied = results.filter(
      (r) => r.action === "metadata-rewritten-and-copied",
    ).length;
    const unchanged = results.filter(
      (r) =>
        r.action === "ok" ||
        r.action === "skipped-no-sniff" ||
        r.action === "skipped-dry-run",
    ).length;
    const errors = results
      .filter((r) => r.action === "error" && r.error)
      .map((r) => ({ key: r.key, error: r.error ?? "" }));

    await writer.write({
      type: "status",
      message: `Done. scanned=${scanned} rewritten=${rewritten} copied=${copied} unchanged=${unchanged} errors=${errors.length}`,
    });
    return { scanned, rewritten, copied, unchanged, errors };
  },
});

export const curriculumImageContentTypeFixerWorkflow = createWorkflow({
  id: CURRICULUM_IMAGE_CONTENT_TYPE_FIXER_WORKFLOW_ID,
  inputSchema,
  outputSchema,
})
  .then(listObjectsStep)
  .map(async ({ inputData }) => inputData.items)
  .foreach(fixOneObjectStep, { concurrency: 8 })
  .then(summarizeStep)
  .commit();
