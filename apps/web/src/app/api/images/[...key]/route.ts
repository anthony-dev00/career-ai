import { NextRequest, NextResponse } from "next/server";

import { getSignedR2Url, isR2Configured } from "@/lib/r2-client";
import { logger } from "@/lib/logger";

// Signed URL is valid for 7 days. The redirect response is cached by browsers
// for 1 hour (max-age=3600) and by CDN/proxies for 24 hours (s-maxage=86400),
// so signing only happens once per cache window — not on every image render.
const SIGNED_URL_EXPIRY_SECONDS = 7 * 24 * 60 * 60;
const REDIRECT_BROWSER_CACHE_SECONDS = 60 * 60;
const REDIRECT_CDN_CACHE_SECONDS = 24 * 60 * 60;

// Only serve keys under known image prefixes to prevent enumeration of
// unrelated objects (audio, transcripts, PDFs) in the same R2 bucket.
const ALLOWED_KEY_PREFIXES = [
  "work-sim-images/",
  "curriculum-images/",
];

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await params;

  if (!Array.isArray(segments) || segments.length === 0) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = segments.join("/");

  if (key.includes("..") || key.includes("//")) {
    return new NextResponse("Bad request", { status: 400 });
  }

  const allowed = ALLOWED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
  if (!allowed) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (!isR2Configured()) {
    logger.warn({ key }, "[api/images] R2 not configured; image unavailable");
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const signedUrl = await getSignedR2Url(key, SIGNED_URL_EXPIRY_SECONDS);

    const response = NextResponse.redirect(signedUrl, { status: 307 });
    response.headers.set(
      "Cache-Control",
      `public, max-age=${REDIRECT_BROWSER_CACHE_SECONDS}, s-maxage=${REDIRECT_CDN_CACHE_SECONDS}, stale-while-revalidate=3600`,
    );
    return response;
  } catch (error) {
    logger.error(
      { key, error: error instanceof Error ? error.message : String(error) },
      "[api/images] Failed to generate signed R2 URL",
    );
    return new NextResponse("Internal server error", { status: 500 });
  }
}
