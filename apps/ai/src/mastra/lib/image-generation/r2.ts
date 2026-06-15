import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { imageGenerationLogger } from "../../logger";

const R2_UPLOAD_TIMEOUT_MS = 30_000;

/**
 * 100 years in seconds. R2 uses static HMAC access keys (not STS temporary
 * credentials), so there is no enforced 7-day ceiling unlike AWS S3.
 * This effectively produces never-expiring URLs without any DB schema changes.
 *
 * Used only when the signed URL is stored off-line. The `/api/images` route
 * on the web side uses a short 7-day expiry because it re-signs on every
 * cache miss.
 */
const SIGNED_URL_EXPIRY_SECONDS = 100 * 365 * 24 * 60 * 60;

let r2Client: S3Client | null = null;

function getR2Client(): S3Client | null {
  if (r2Client) return r2Client;

  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  r2Client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return r2Client;
}

/**
 * Generate a presigned GET URL for an R2 object.
 * Mirrors the implementation in apps/web/src/lib/r2-client.ts so the
 * generator can sign URLs server-side without depending on the web app.
 */
export async function getSignedR2Url(
  key: string,
  expiresIn: number = SIGNED_URL_EXPIRY_SECONDS,
): Promise<string | null> {
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;
  if (!client || !bucket) return null;

  try {
    return await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn },
    );
  } catch (error) {
    imageGenerationLogger.error("[r2] Failed to generate signed URL.", {
      key,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
    });
    return null;
  }
}

export type R2UploadResult = {
  /**
   * The R2 object key used for the upload. May differ from the key the
   * caller supplied if `uploadImageToR2` sniffed the body bytes and
   * rewrote the extension to match (e.g. caller asked for `.webp`, the
   * upstream model returned SVG → final key uses `.svg`). Always use this
   * returned value when building the public URL — the caller's input key
   * is treated as a "preferred prefix + extension hint", not a contract.
   */
  key: string;
  /** Content-Type set on the R2 object — same value as in the response header. */
  contentType: string;
};

/**
 * Sniff the leading bytes of an image to derive its MIME type and the
 * canonical file extension. Strictly checks magic bytes — no extension or
 * Content-Type from the caller is trusted, because the whole reason this
 * helper exists is that those upstream signals lie (fal/Recraft returned
 * SVG as `application/octet-stream` with a key the caller picked as
 * `.webp`, and the resulting object failed to render anywhere).
 *
 * Returns `null` when the bytes don't match a known image format — the
 * caller decides whether to fall back to a default or refuse the upload.
 */
export function sniffImageType(
  bytes: Uint8Array,
): { mime: string; ext: "webp" | "png" | "jpg" | "gif" | "svg" } | null {
  // WEBP: "RIFF" + 4 bytes size + "WEBP".
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A.
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // JPEG: starts with FF D8 FF (any JFIF / EXIF / Adobe variant).
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // GIF: "GIF87a" or "GIF89a".
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: "image/gif", ext: "gif" };
  }

  // SVG: text-based, so look at the first ~300 bytes after optional UTF-8
  // BOM / whitespace / XML prolog. Recraft's `vector_illustration/*`
  // styles return SVG; fal serves it as `application/octet-stream`, so
  // this is the only reliable signal we have.
  const headLen = Math.min(bytes.length, 300);
  let head = Buffer.from(bytes.subarray(0, headLen)).toString("utf-8");
  if (head.charCodeAt(0) === 0xfeff) head = head.slice(1); // strip BOM
  const trimmed = head.trimStart().toLowerCase();
  if (
    trimmed.startsWith("<svg") ||
    /^<\?xml[^>]*\?>\s*(?:<!--[\s\S]*?-->\s*)*<svg\b/i.test(trimmed)
  ) {
    return { mime: "image/svg+xml", ext: "svg" };
  }

  return null;
}

/** Rewrite the trailing `.<ext>` of a key with the given extension. */
function withExtension(key: string, ext: string): string {
  return key.replace(/\.[^./]+$/, `.${ext}`);
}

/**
 * Download an image from a source URL and upload it to R2.
 *
 * Returns the R2 object key on success. The caller constructs a relative
 * URL (`/api/images/<key>`) — the web `/api/images/[...key]` route
 * generates a fresh short-lived signed URL on demand, so no absolute
 * origin is needed here.
 *
 * Returns `null` on any failure; the caller's pipeline decides whether
 * to fall back to the ephemeral source URL or to an Unsplash result.
 */
export async function uploadImageToR2(params: {
  sourceUrl: string;
  key: string;
  contentType?: string;
}): Promise<R2UploadResult | null> {
  const client = getR2Client();
  const bucket = process.env.R2_BUCKET_NAME;

  if (!client || !bucket) {
    imageGenerationLogger.warn(
      "[r2] R2 is not configured. Skipping upload.",
    );
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), R2_UPLOAD_TIMEOUT_MS);

  try {
    // `clearTimeout` MUST run on every exit path — including fetch
    // throwing (network error/abort) — otherwise the AbortController
    // stays scheduled and we leak timers on repeated failures.
    const response = await fetch(params.sourceUrl, {
      signal: controller.signal,
    });

    if (!response.ok) {
      imageGenerationLogger.error("[r2] Failed to download source image.", {
        sourceUrl: params.sourceUrl,
        status: response.status,
      });
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    // Sniff the actual bytes to derive Content-Type + the canonical
    // extension. We do NOT trust:
    //   - the upstream response's Content-Type header (fal serves SVG
    //     from Recraft's `vector_illustration/*` styles as
    //     `application/octet-stream` — a lie),
    //   - the caller-supplied `params.contentType` (callers pass a default
    //     from a preset that may not match the model's actual output), or
    //   - the extension on `params.key` (callers hard-code `.webp` from
    //     the preset table; same drift).
    // If sniffing fails we fall back to the caller-provided contentType,
    // then the response header, then octet-stream — and we keep the key
    // unchanged in that case so the caller can audit the mismatch.
    const sniffed = sniffImageType(buffer);

    const detectedHeader = response.headers
      .get("content-type")
      ?.split(";")[0]
      ?.trim();

    const contentType = sniffed
      ? sniffed.mime
      : params.contentType ?? detectedHeader ?? "application/octet-stream";

    const finalKey = sniffed ? withExtension(params.key, sniffed.ext) : params.key;

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: finalKey,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "private, max-age=31536000, immutable",
      }),
    );

    return { key: finalKey, contentType };
  } catch (error) {
    imageGenerationLogger.error("[r2] Image upload failed.", {
      key: params.key,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : undefined,
      code: (error as { code?: string })?.code,
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
