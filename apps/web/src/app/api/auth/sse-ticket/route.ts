import crypto from "crypto";
import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getRateLimitKey } from "@/lib/auth/rate-limit";

/**
 * D3: Issue a short-lived, single-use opaque ticket for SSE EventSource auth.
 *
 * Why: EventSource (the standard SSE client API) cannot send custom Authorization
 * headers, so historical clients put the raw access JWT in the `?token=` query
 * string. JWTs in URLs leak via referer headers, browser history, web-server
 * access logs, and CDN edge logs. They also typically have multi-minute TTLs,
 * which makes any leak materially exploitable.
 *
 * Design:
 *  - The ticket itself IS the database row's primary key — no hash. Tickets
 *    live ≤30 seconds, never leave the trusted client→server channel after
 *    issuance, and are single-use (consumed atomically by the Python service
 *    via UPDATE ... WHERE consumed_at IS NULL ... RETURNING).
 *  - 256 bits of cryptographic randomness via crypto.randomBytes(32).
 *  - Per-user rate limit prevents a compromised client from harvesting
 *    long-lived tickets en masse (60/min — generous for legitimate reconnects).
 *
 * Threat model improvement:
 *  - Even if a ticket leaks (referer, log scrape), the worst-case window is
 *    30 seconds AND first-use wins. JWT leak = N-minute window of full account
 *    access; ticket leak = ≤30s window of one SSE stream subscription.
 */

const TICKET_TTL_MS = 30_000;

const ticketLimiter = createRateLimiter("auth/sse-ticket", {
  maxTokens: 60,
  windowMs: 60_000,
});

export async function POST(request: Request) {
  try {
    const rl = await ticketLimiter.check(getRateLimitKey(request));
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many ticket requests. Please slow down." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ticket = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + TICKET_TTL_MS);

    await prisma.sseTicket.create({
      data: {
        id: ticket,
        userId,
        expiresAt,
      },
    });

    return NextResponse.json({
      ticket,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to issue SSE ticket.",
      logTag: "[auth/sse-ticket]",
    });
  }
}
