import { NextResponse } from "next/server";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import {
  getR2BucketName,
  getR2Client,
  getR2PublicUrl,
  isR2Configured,
} from "@/lib/r2-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Up to ~5 MB to keep round-trips snappy. Avatars are tiny in practice.
const MAX_BYTES = 5 * 1024 * 1024;

// Whitelist mime types we'll actually display. PNG / JPEG / WebP cover every
// modern browser export pathway; SVG is excluded on purpose (XSS surface).
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const extByMime: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const removeBodySchema = z.object({ remove: z.literal(true) });

/**
 * POST /api/user/avatar
 *
 * Body: multipart/form-data with a single `file` field (image), OR
 *       application/json `{ "remove": true }` to clear the current avatar.
 *
 * Stores the image at `avatars/<userId>/<timestamp>.<ext>` in R2 and writes
 * the public URL back to `User.image`. Returns `{ image: string | null }`.
 */
export async function POST(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") ?? "";

    // ── JSON "remove" branch: nullify the avatar without touching storage. ──
    if (contentType.includes("application/json")) {
      const body = await request.json().catch(() => null);
      const parsed = removeBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Send { remove: true } to clear the avatar." },
          { status: 400 },
        );
      }
      await prisma.user.update({
        where: { id: userId },
        data: { image: null },
      });
      return NextResponse.json({ image: null });
    }

    // ── Upload branch ─────────────────────────────────────────────────────
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Expected multipart/form-data with a `file` field." },
        { status: 400 },
      );
    }

    if (!isR2Configured()) {
      // Without storage we can't persist anything — fail closed rather than
      // silently storing a giant data: URL on the user row.
      return NextResponse.json(
        {
          error:
            "Avatar uploads are temporarily unavailable. Contact your administrator.",
        },
        { status: 503 },
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing `file` field." },
        { status: 400 },
      );
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `Image too large. Max ${MAX_BYTES / (1024 * 1024)} MB.` },
        { status: 413 },
      );
    }
    const mime = file.type.toLowerCase();
    if (!ALLOWED_MIME.has(mime)) {
      return NextResponse.json(
        { error: "Unsupported image type. Use PNG, JPEG, WebP, or GIF." },
        { status: 415 },
      );
    }

    void extByMime;
    // Avatars don't need to be the original photo — compress aggressively to
    // 256×256 WebP @ q80. Keeps the asset tiny (typically 10–30 kB) so the
    // sidebar avatar loads instantly. `EXIF rotation` is auto-applied via
    // `.rotate()` so portrait phone photos display correctly.
    const TARGET_SIZE = 256;
    const inputBuffer = Buffer.from(await file.arrayBuffer());

    // `file.type` is browser-supplied and trivially spoofed (a renamed
    // .exe will happily report `image/png`). Have sharp sniff the actual
    // magic bytes and reject when the detected format doesn't match the
    // claimed MIME. sharp would already throw on truly non-image bytes,
    // but this catches polyglots and gives the user a clearer error
    // than "[Error: Input buffer contains unsupported image format]".
    const sharpInput = sharp(inputBuffer);
    const meta = await sharpInput.metadata();
    const detectedFormat = meta.format ?? "";
    const claimedFormat = mime.replace(/^image\//, "");
    // sharp uses "jpeg" for both image/jpeg and image/jpg.
    const normalizedClaim = claimedFormat === "jpg" ? "jpeg" : claimedFormat;
    if (detectedFormat !== normalizedClaim) {
      return NextResponse.json(
        {
          error: `Image content does not match its declared type (${mime}).`,
        },
        { status: 415 },
      );
    }

    const compressed = await sharpInput
      .rotate()
      .resize(TARGET_SIZE, TARGET_SIZE, { fit: "cover", position: "centre" })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();

    const outMime = "image/webp";
    // Timestamped key so successive uploads don't cache-collide.
    const key = `avatars/${userId}/${Date.now()}.webp`;
    const client = getR2Client();
    const bucket = getR2BucketName();
    if (!client || !bucket) {
      return NextResponse.json(
        { error: "Storage is not configured." },
        { status: 503 },
      );
    }

    // Capture the previous avatar URL BEFORE we touch storage so we can
    // a) garbage-collect the old R2 object once the DB commit lands, and
    // b) reverse our own write if the DB update fails (no orphan blob).
    const prevUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { image: true },
    });
    const previousImageUrl = prevUser?.image ?? null;

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: compressed,
        ContentType: outMime,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const publicUrl = getR2PublicUrl(key);
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { image: publicUrl },
      });
    } catch (dbErr) {
      // DB update failed — delete the just-uploaded blob so the user's
      // avatar key prefix doesn't accumulate orphans. Best-effort: if
      // the delete also fails, log but still surface the original DB
      // error to the client.
      try {
        await client.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: key }),
        );
      } catch (cleanupErr) {
        logger.warn(
          { err: cleanupErr, key },
          "[avatar] failed to clean up uploaded blob after DB error",
        );
      }
      throw dbErr;
    }

    // Fire-and-forget delete of the prior avatar object so successive
    // uploads don't accumulate timestamped blobs in `avatars/<userId>/`.
    // We only attempt this when the URL points at our own bucket prefix
    // (a defaulted gravatar / SSO image URL is left alone) and we never
    // surface a failure — the new avatar is already live.
    if (previousImageUrl && previousImageUrl !== publicUrl) {
      const oldKey = extractR2KeyFromUrl(previousImageUrl);
      if (oldKey && oldKey.startsWith(`avatars/${userId}/`)) {
        void client
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: oldKey }))
          .catch((err) => {
            logger.warn(
              { err, oldKey },
              "[avatar] failed to delete previous avatar blob",
            );
          });
      }
    }

    return NextResponse.json({ image: publicUrl });
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to update avatar");
    return NextResponse.json(
      { error: "Could not update avatar. Please try again." },
      { status: 500 },
    );
  }
}

/**
 * Recover the R2 object key from a public URL. The helper only handles
 * URLs produced by `getR2PublicUrl(key)` — i.e. the bucket's own host
 * with the key as the URL pathname. External / SSO avatar URLs return
 * null and the caller skips the delete.
 */
function extractR2KeyFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    // R2 public URLs use the bucket subdomain; the key is everything
    // after the leading slash.
    const path = parsed.pathname.replace(/^\/+/, "");
    return path || null;
  } catch {
    return null;
  }
}
