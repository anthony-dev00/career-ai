import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";

import { logger } from "@/lib/logger";
import { getUser } from "@/utils/auth";
import { createRateLimiter } from "@/lib/auth/rate-limit";
import {
  getR2BucketName,
  getR2Client,
  getR2PublicUrl,
  isR2Configured,
} from "@/lib/r2-client";

// Defends the API process against decompression-bomb images. Sharp's
// default is ~268 MP which can balloon to ~1 GB resident in libvips for
// a 4-byte/pixel decode buffer. 24 MP covers typical curriculum photos
// (most phone shots are ≤12 MP at default quality). Note that some
// devices (e.g. iPhone 16 Pro Max in ProRAW / full-res mode) can capture
// ~48 MP — those hit this ceiling and surface as a generic
// "decode_failed" error rather than a "file too large" message. Raise
// or document if that becomes a recurring pain point for authors.
const MAX_DECODE_PIXELS = 24_000_000;

// Allow-list of legitimate `purpose` values. Anything else collapses to
// "general" so an attacker can't smuggle huge strings (or path-shape
// segments after the `_` sanitizer) into the R2 key.
const ALLOWED_PURPOSES = new Set(["curriculum_image", "general"]);

// Per-user, not per-IP, since the endpoint is auth-required. 60 uploads
// per minute is generous for a human author but stops a single account
// from saturating the API instance.
const uploadLimiter = createRateLimiter("upload", {
  maxTokens: 60,
  windowMs: 60_000,
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ── Limits ────────────────────────────────────────────────────────────
//
// MAX_INPUT_BYTES is the hard input ceiling: anything bigger and we
// reject immediately with a clear 413. Pictures from modern phones come
// in around 3–6 MB so 10 MB gives plenty of headroom.
//
// TARGET_MAX_BYTES is what we aim for after sharp compression — we
// step the WebP quality down (then resize) until we land under it.
// Keeping it well under 1 MB protects downstream consumers (incl.
// Server Actions in components/routes that read the doc back).
const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB hard ceiling
const TARGET_MAX_BYTES = 900 * 1024; //  ≈900 KB after compression
const MAX_WIDTH = 1920;

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

/** sharp's format string for a given browser-reported mime. */
function expectedSharpFormat(mime: string): string {
  if (mime === "image/jpg" || mime === "image/jpeg") return "jpeg";
  if (mime === "image/heic" || mime === "image/heif") return "heif";
  return mime.replace(/^image\//, "");
}

/**
 * Iteratively shrink an image until it fits TARGET_MAX_BYTES. Strategy:
 *
 *   pass 1: WebP @ q82, resized to ≤MAX_WIDTH
 *   pass 2: drop quality to 70
 *   pass 3: drop quality to 55 + halve max width
 *   pass 4: drop quality to 40 + halve max width again
 *
 * For 99% of inputs pass 1 hits the budget; the fallback passes catch
 * pathological cases like screenshots of dense text at 4× DPI.
 */
async function compressUnderBudget(
  input: Buffer,
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const passes: Array<{ quality: number; maxWidth: number }> = [
    { quality: 82, maxWidth: MAX_WIDTH },
    { quality: 70, maxWidth: MAX_WIDTH },
    { quality: 55, maxWidth: Math.round(MAX_WIDTH / 2) },
    { quality: 40, maxWidth: Math.round(MAX_WIDTH / 4) },
  ];
  for (const { quality, maxWidth } of passes) {
    const pipeline = sharp(input, { limitInputPixels: MAX_DECODE_PIXELS })
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality, effort: 4 });
    const buffer = await pipeline.toBuffer();
    if (buffer.length <= TARGET_MAX_BYTES) {
      const meta = await sharp(buffer, {
        limitInputPixels: MAX_DECODE_PIXELS,
      }).metadata();
      return {
        buffer,
        width: meta.width ?? 0,
        height: meta.height ?? 0,
      };
    }
  }
  // Final pass — accept the smallest variant even if over budget.
  const final = await sharp(input, { limitInputPixels: MAX_DECODE_PIXELS })
    .rotate()
    .resize({ width: Math.round(MAX_WIDTH / 4), withoutEnlargement: true })
    .webp({ quality: 35, effort: 5 })
    .toBuffer();
  const meta = await sharp(final, {
    limitInputPixels: MAX_DECODE_PIXELS,
  }).metadata();
  return {
    buffer: final,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
  };
}

/**
 * POST /api/upload
 *
 * multipart/form-data:
 *   - `file`     File   (required) — the image to upload
 *   - `purpose`  string (optional) — keys the R2 prefix; defaults to "general"
 *
 * Pipeline:
 *   1. Auth — must be a signed-in user
 *   2. Validate MIME + sniff actual format (no MIME spoofing)
 *   3. Reject if > 10 MB on the wire (clear 413)
 *   4. Compress with sharp until ≤ ~900 KB (WebP)
 *   5. Stash in R2 at `uploads/<purpose>/<userId>/<ts>-<rand>.webp`
 *   6. Return { url, sizeBytes, originalSizeBytes, width, height }
 */
export async function POST(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Per-user rate gate. Stops a single signed-in account from spamming
    // the encoder pipeline. Anonymous traffic is already blocked above.
    const rl = await uploadLimiter.check(userId);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many uploads. Please slow down.", code: "rate_limited" },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        {
          error:
            "Expected multipart/form-data with `file` (and optional `purpose`).",
        },
        { status: 400 },
      );
    }

    if (!isR2Configured()) {
      return NextResponse.json(
        {
          error:
            "Image storage is not configured on this environment. Contact your administrator.",
        },
        { status: 503 },
      );
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch (err) {
      // Body too large at the framework boundary, malformed multipart, etc.
      logger.warn({ err }, "[api/upload] formData parse failed");
      return NextResponse.json(
        {
          error:
            "Could not read upload. The file may be larger than the server allows.",
        },
        { status: 413 },
      );
    }

    const file = form.get("file");
    // Allow-list keeps an attacker out of the R2 key path. Anything not
    // in `ALLOWED_PURPOSES` falls back to a safe default rather than
    // landing arbitrary strings in storage.
    const rawPurpose = String(form.get("purpose") ?? "general");
    const purpose = ALLOWED_PURPOSES.has(rawPurpose) ? rawPurpose : "general";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing `file` field." },
        { status: 400 },
      );
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty." }, { status: 400 });
    }
    if (file.size > MAX_INPUT_BYTES) {
      return NextResponse.json(
        {
          error: `Image too large. Max ${
            MAX_INPUT_BYTES / (1024 * 1024)
          } MB — yours is ${(file.size / (1024 * 1024)).toFixed(1)} MB.`,
          code: "file_too_large",
          maxBytes: MAX_INPUT_BYTES,
          actualBytes: file.size,
        },
        { status: 413 },
      );
    }
    const mime = file.type.toLowerCase();
    if (!ALLOWED_MIME.has(mime)) {
      return NextResponse.json(
        {
          error: `Unsupported image type "${mime}". Use PNG, JPEG, WebP, GIF, or HEIC.`,
          code: "unsupported_type",
        },
        { status: 415 },
      );
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    // Sniff the actual format from magic bytes — defends against renamed
    // .exe files and gives a precise error instead of a sharp crash.
    let meta;
    try {
      meta = await sharp(inputBuffer, {
        limitInputPixels: MAX_DECODE_PIXELS,
        // animated=true makes sharp tell us when a GIF has multiple
        // frames so we can refuse instead of silently flattening.
        animated: true,
      }).metadata();
    } catch (err) {
      logger.warn({ err }, "[api/upload] sharp metadata failed");
      return NextResponse.json(
        {
          error:
            "Could not decode this image. It may be corrupted or not a real image file.",
          code: "decode_failed",
        },
        { status: 415 },
      );
    }
    const detected = meta.format ?? "";

    // Reject animated GIFs (and any other multi-frame container) rather
    // than silently flatten them. The compression pipeline writes a
    // single-frame WebP, which would destroy intent without a warning.
    if ((meta.pages ?? 1) > 1) {
      return NextResponse.json(
        {
          error:
            "Animated images aren't supported. Upload a static image (PNG, JPEG, or single-frame WebP).",
          code: "animated_unsupported",
        },
        { status: 415 },
      );
    }

    // The MIME-vs-magic check rejects when the format sharp detected
    // doesn't match what the browser declared. We're lenient here: if
    // sharp's detected format is in the same allowed family (e.g.
    // some Android cameras report image/jpeg for HEIC), accept and
    // continue. The magic byte signal is the real source of truth.
    const allowedDetected = new Set([
      "jpeg",
      "png",
      "webp",
      "gif",
      "heif",
    ]);
    if (!allowedDetected.has(detected)) {
      const claimed = expectedSharpFormat(mime);
      return NextResponse.json(
        {
          error: `Image content (${detected || "unknown"}) is not a supported image format (declared ${mime}, expected ${claimed}).`,
          code: "mime_mismatch",
        },
        { status: 415 },
      );
    }

    // Compress.
    let compressed: Awaited<ReturnType<typeof compressUnderBudget>>;
    try {
      compressed = await compressUnderBudget(inputBuffer);
    } catch (err) {
      logger.error({ err }, "[api/upload] sharp compress failed");
      return NextResponse.json(
        {
          error: "Image compression failed. Try a different image.",
          code: "compress_failed",
        },
        { status: 500 },
      );
    }

    // Even after all 4 compression passes a pathological input might
    // still exceed budget. Better to surface a real error than save a
    // huge blob.
    if (compressed.buffer.length > TARGET_MAX_BYTES) {
      return NextResponse.json(
        {
          error:
            "Could not compress this image below 1 MB while keeping it readable. Resize or crop it first and try again.",
          code: "compression_budget_exceeded",
          finalBytes: compressed.buffer.length,
          targetBytes: TARGET_MAX_BYTES,
        },
        { status: 413 },
      );
    }

    // Store in R2 under uploads/<purpose>/<userId>/<ts>-<rand>.webp
    const client = getR2Client();
    const bucket = getR2BucketName();
    if (!client || !bucket) {
      return NextResponse.json(
        { error: "Storage is not configured." },
        { status: 503 },
      );
    }
    // crypto.randomUUID is collision-safe without depending on Math.random.
    const rand = randomUUID().replace(/-/g, "").slice(0, 8);
    const key = `uploads/${purpose}/${userId}/${Date.now()}-${rand}.webp`;
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: compressed.buffer,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const url = getR2PublicUrl(key);
    logger.info(
      {
        userId,
        purpose,
        key,
        originalBytes: file.size,
        compressedBytes: compressed.buffer.length,
        width: compressed.width,
        height: compressed.height,
      },
      "[api/upload] image stored",
    );

    // Intentionally omit `key` — it would leak the internal R2 path
    // structure (`uploads/{purpose}/{userId}/{ts}-{rand}.webp`) and
    // give any authenticated user a map of the storage scheme. The
    // client only ever needs `url` to render the asset.
    return NextResponse.json({
      url,
      sizeBytes: compressed.buffer.length,
      originalSizeBytes: file.size,
      width: compressed.width,
      height: compressed.height,
      format: "webp",
    });
  } catch (err) {
    logger.error({ err }, "[api/upload] unhandled error");
    return NextResponse.json(
      {
        error: "Upload failed unexpectedly.",
        code: "internal_error",
      },
      { status: 500 },
    );
  }
}
