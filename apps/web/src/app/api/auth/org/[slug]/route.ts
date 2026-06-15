import { NextResponse } from "next/server";

import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";

// Thin proxy to the auth app's org slug lookup. Mirrors the pattern used by
// /api/auth/discover — same rate-limit policy, same upstream handling.
const limiter = createRateLimiter("auth/org-slug", {
  maxTokens: 30,
  windowMs: 60_000,
});

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rl = await limiter.check(ip);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const { slug } = await params;
    if (!slug || !SLUG_RE.test(slug)) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
    }

    const authAppUrl = process.env.AUTH_APP_URL;
    if (!authAppUrl) {
      return NextResponse.json(
        { error: "Authentication service is not configured." },
        { status: 503 },
      );
    }

    const upstream = await fetch(
      `${authAppUrl}/api/auth/org/${encodeURIComponent(slug)}`,
      { method: "GET", headers: { Accept: "application/json" } },
    );

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to look up organization.",
      logTag: "[auth/org]",
    });
  }
}
