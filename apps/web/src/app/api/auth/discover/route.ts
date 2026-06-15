import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  createRateLimiter,
  getClientIp,
} from "@/lib/auth/rate-limit";

const discoverSchema = z.object({
  email: z.string().email(),
});

// Per-IP: bounds bulk enumeration probes from a single source.
const limiter = createRateLimiter("auth/discover", {
  maxTokens: 30,
  windowMs: 60_000,
});

// Per-email: caps repeated lookups against the same address. Without this
// an attacker spread across many IPs (e.g., a botnet) can still poke a
// single email indefinitely. Mirrors the per-email cooldown in
// /api/auth/forget-password — discover and forget-password are the two
// pre-auth endpoints that trade an email for an "exists" signal.
const emailLimiter = createRateLimiter("auth/discover/email", {
  maxTokens: 5,
  windowMs: 60 * 60_000,
});

export async function POST(request: Request) {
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

    const parsed = discoverSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid email address." },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();

    // Per-email cooldown BEFORE the User lookup. The route deliberately
    // returns userExists for UX reasons (see SECURITY NOTE below); without
    // a per-email cap, a distributed attacker can still confirm/deny any
    // single address by sweeping it from many IPs.
    const emailRl = await emailLimiter.check(`email:${email}`);
    if (!emailRl.allowed) {
      const retrySec = Math.max(1, Math.ceil(emailRl.retryAfterMs / 1000));
      return NextResponse.json(
        {
          error: "cooldown",
          message: `Please wait ${retrySec} seconds before trying again.`,
          retryAfterSec: retrySec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retrySec) },
        },
      );
    }

    // ⚠️ SECURITY NOTE — Email enumeration trade-off
    // `userExists` is returned to unauthenticated clients. This is an explicit
    // UX decision: surface "no account" rather than silently pretending
    // everything is fine. The 30 req/min rate limit caps enumeration to ~43K
    // emails/day/IP. Other endpoints (forget-password, sign-in error) still
    // respond generically to avoid amplifying the exposure. If enumeration
    // resistance becomes a priority, remove `userExists` from the response and
    // let sign-in fail generically.
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    const userExists = !!user;

    const domain = email.split("@")[1]?.toLowerCase() ?? "";
    const ssoDomains = await prisma.ssoDomain.findMany({
      where: {
        domain,
        verificationStatus: "VERIFIED",
        ssoConfig: { enabled: true },
      },
      include: {
        ssoConfig: {
          include: {
            organization: {
              select: { id: true, name: true, loginSlug: true },
            },
          },
        },
      },
    });

    const uniqueOrgs = new Map<string, (typeof ssoDomains)[number]>();
    for (const ssoDomain of ssoDomains) {
      if (!uniqueOrgs.has(ssoDomain.ssoConfig.organizationId)) {
        uniqueOrgs.set(ssoDomain.ssoConfig.organizationId, ssoDomain);
      }
    }

    let data: Record<string, unknown> = { ssoRequired: false };
    if (uniqueOrgs.size === 1) {
      const ssoDomain = uniqueOrgs.values().next().value!;
      const config = ssoDomain.ssoConfig;
      const configsForOrg = ssoDomains
        .filter(
          (entry) =>
            entry.ssoConfig.organizationId === config.organizationId,
        )
        .map((entry) => entry.ssoConfig);
      const uniqueConfigs = new Map(
        configsForOrg.map((entry) => [entry.id, entry]),
      );

      if (uniqueConfigs.size > 1) {
        data = {
          ssoRequired: true,
          organizationId: config.organizationId,
          orgName: config.organization.name,
          orgSlug: config.organization.loginSlug,
          multipleProviders: true,
          ssoConfigs: [...uniqueConfigs.values()].map((entry) => ({
            provider: entry.provider,
            ssoConfigId: entry.id,
          })),
        };
      } else {
        data = {
          ssoRequired: true,
          provider: config.provider,
          ssoConfigId: config.id,
          organizationId: config.organizationId,
          orgName: config.organization.name,
          orgSlug: config.organization.loginSlug,
          passwordFallback: config.passwordFallback,
          enforceSSO: config.enforceSSO,
        };
      }
    } else if (uniqueOrgs.size > 1) {
      data = {
        multipleOrgs: true,
        orgs: [...uniqueOrgs.values()].map((entry) => ({
          provider: entry.ssoConfig.provider,
          ssoConfigId: entry.ssoConfig.id,
          organizationId: entry.ssoConfig.organizationId,
          orgName: entry.ssoConfig.organization.name,
          orgSlug: entry.ssoConfig.organization.loginSlug,
        })),
      };
    }

    // If domain-based discovery returns ssoRequired:false but the user is a
    // member of an enforced org, override — without this, the UI shows a
    // password form that rejects on submit.
    if (data?.ssoRequired === false && user) {
      const noBreakGlass = {
        OR: [
          { breakGlassActiveUntil: null },
          { breakGlassActiveUntil: { lt: new Date() } },
        ],
      };

      const enforcedMembership = await prisma.organizationMember.findFirst({
        where: {
          userId: user.id,
          organization: {
            ssoConfigs: {
              some: {
                enabled: true,
                enforceSSO: true,
                passwordFallback: false,
                ...noBreakGlass,
              },
            },
          },
        },
        select: {
          organizationId: true,
          organization: {
            select: {
              name: true,
              ssoConfigs: {
                where: {
                  enabled: true,
                  enforceSSO: true,
                  passwordFallback: false,
                  ...noBreakGlass,
                },
                select: { id: true, provider: true },
                take: 1,
              },
            },
          },
        },
      });

      const enforced = enforcedMembership?.organization.ssoConfigs[0];
      if (enforced) {
        data = {
          ssoRequired: true,
          ssoConfigId: enforced.id,
          provider: enforced.provider,
          organizationId: enforcedMembership!.organizationId,
          orgName: enforcedMembership!.organization.name,
          passwordFallback: false,
          enforceSSO: true,
        };
      }
    }

    // Always return 200 from this route — `userExists` is the contract the
    // sign-in UI consumes and it's always present. Surfacing the upstream's
    // status (e.g. 404 when better-auth has no discover endpoint) breaks
    // every caller doing `res.ok()`.
    return NextResponse.json({ ...data, userExists });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to check SSO status.",
      logTag: "[auth/discover]",
    });
  }
}
