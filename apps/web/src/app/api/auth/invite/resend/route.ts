import { NextResponse } from "next/server";
import { z } from "zod";

import { generateInviteToken } from "@/lib/crypto";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { sendUserInviteEmail } from "@/lib/resend";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";

// Invitee-facing self-service resend. The endpoint must remain reachable by
// anonymous callers — the user clicking "resend my invite" is by definition
// not authenticated yet. Without per-token + per-IP rate limits anyone could
// trigger an email blast at any inbox where a valid invite exists, so we
// gate aggressively on both keys.
//
// We also reject revoked invites (the previous version only checked
// `redeemedAt`), so a revoked invite can't keep generating fresh tokens via
// this endpoint.

const schema = z.object({
  token: z.string().min(10),
});

// Per-IP cap: 10 resends/minute. Bounds bulk enumeration probes.
const ipLimiter = createRateLimiter("auth/invite/resend/ip", {
  maxTokens: 10,
  windowMs: 60_000,
});

// Per-token cap: 3 resends/hour. Even a legitimate invitee shouldn't need
// more than that in 60 minutes; anything more is abuse / a runaway script.
const tokenLimiter = createRateLimiter("auth/invite/resend/token", {
  maxTokens: 3,
  windowMs: 60 * 60_000,
});

export async function POST(request: Request) {
  const ip = getClientIp(request);

  try {
    const ipRl = await ipLimiter.check(ip);
    if (!ipRl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(ipRl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const parsed = schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    // Per-token rate-limit BEFORE the DB lookup so spamming the same token
    // is cheap to reject and can't drive arbitrary read load.
    const tokenRl = await tokenLimiter.check(`token:${parsed.data.token}`);
    if (!tokenRl.allowed) {
      return NextResponse.json(
        {
          error: "Too many resend attempts for this invite. Please wait.",
          code: "rate_limited",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(Math.ceil(tokenRl.retryAfterMs / 1000)),
          },
        },
      );
    }

    const invite = await prisma.userInvite.findUnique({
      where: { token: parsed.data.token },
      include: { organization: true },
    });

    if (!invite) {
      return NextResponse.json({ error: "Invite not found" }, { status: 404 });
    }

    if (invite.revokedAt) {
      // Distinct from redeemed — revoked invites should never produce a new
      // link; the admin who revoked it expected the redirect to die.
      return NextResponse.json({ error: "Invite revoked" }, { status: 410 });
    }

    if (invite.redeemedAt) {
      return NextResponse.json({ error: "Invite already used" }, { status: 410 });
    }

    const expiresAt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    const token = generateInviteToken();

    const updated = await prisma.userInvite.update({
      where: { id: invite.id },
      data: {
        token,
        expiresAt,
        redeemedAt: null,
      },
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";
    const signupUrl = `${baseUrl}/auth/invite/${updated.token}`;
    void sendUserInviteEmail({
      to: updated.email,
      name: updated.name,
      signupUrl,
      expiresAt,
    }).catch((error) => {
      logger.error({ error: String(error) }, "[auth/invite/resend] failed to send invite");
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to resend invite.",
      logTag: "[auth/invite/resend]",
    });
  }
}
