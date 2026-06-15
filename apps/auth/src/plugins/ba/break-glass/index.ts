import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prisma } from "@thorneai/db";
import { emitAuditEvent } from "../../../lib/audit";

/**
 * Break-glass gate for password sign-in.
 *
 * Blocks `/sign-in/email` for users whose ACTIVE membership is in an
 * organization with `SsoConfig.enforceSSO=true` and `passwordFallback=false`.
 * The rejection is NOT bypassable by normal password auth — only a
 * SYSTEM_ADMIN-activated "break-glass" window (via `breakGlassActiveUntil`)
 * lets password logins through while SSO is down or broken.
 *
 * Audit taxonomy:
 *   - Rejection (SSO enforced, no fallback, no open window)
 *       → `PASSWORD_LOGIN_BLOCKED` (existing enum value, most accurate name)
 *   - Allowed via open break-glass window
 *       → `BREAK_GLASS_USED` (distinct from the admin-scoped
 *         BREAK_GLASS_ACTIVATED/DEACTIVATED state-change events)
 */

type SsoEnforcementConfig = {
  enforceSSO: boolean;
  passwordFallback: boolean;
  breakGlassActiveUntil: Date | null;
};

export type BreakGlassDecision =
  | { allow: true; reason: "no_enforcement" | "break_glass" }
  | { allow: false; reason: "sso_required" };

/**
 * Pure classifier: given an SSO config (or null) and a clock, decide whether
 * password sign-in should be allowed for a membership in that org, and why.
 *
 * Exposed for unit tests and for reuse wherever the "should password auth
 * be blocked?" question needs the same semantics (e.g. a future pre-flight
 * endpoint for the web app's login form).
 */
export function isBreakGlassActive(
  config: SsoEnforcementConfig | null,
  now: Date,
): BreakGlassDecision {
  // No config at all, or SSO not enforced, or password fallback allowed →
  // password sign-in is fine. The caller can short-circuit.
  if (!config) return { allow: true, reason: "no_enforcement" };
  if (!config.enforceSSO) return { allow: true, reason: "no_enforcement" };
  if (config.passwordFallback) return { allow: true, reason: "no_enforcement" };

  // SSO enforced, no password fallback. Break-glass is the only loophole.
  if (
    config.breakGlassActiveUntil &&
    config.breakGlassActiveUntil.getTime() > now.getTime()
  ) {
    return { allow: true, reason: "break_glass" };
  }

  return { allow: false, reason: "sso_required" };
}

/**
 * Extract a best-effort IP from the incoming request. `x-forwarded-for`
 * may be a comma-separated list (client, proxy1, proxy2); we use the first
 * entry which is the original client.
 */
function extractIp(headers: Headers | undefined): string | null {
  if (!headers) return null;
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? null;
}

function extractUserAgent(headers: Headers | undefined): string | null {
  return headers?.get("user-agent") ?? null;
}

export const breakGlass = (): BetterAuthPlugin => ({
  id: "thorneai-break-glass",
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path === "/sign-in/email",
        handler: createAuthMiddleware(async (ctx) => {
          const body = ctx.body as { email?: unknown } | undefined;
          const email = body?.email;
          if (typeof email !== "string" || !email) return;

          // Case-insensitive lookup matches better-auth's own sign-in behavior
          // and avoids letting `Alice@Example.com` slip past policy for a user
          // stored as `alice@example.com`.
          const normalizedEmail = email.toLowerCase();

          const user = await prisma.user.findFirst({
            where: { email: normalizedEmail },
            select: { id: true },
          });
          // Don't leak user existence — if the email isn't in our system, let
          // better-auth's own email/password flow reject with its standard
          // error and timing.
          if (!user) return;

          const memberships = await prisma.organizationMember.findMany({
            where: { userId: user.id, status: "ACTIVE" },
            select: {
              organizationId: true,
              organization: {
                select: {
                  ssoConfigs: {
                    where: { enabled: true },
                    select: {
                      enforceSSO: true,
                      passwordFallback: true,
                      breakGlassActiveUntil: true,
                    },
                  },
                },
              },
            },
          });

          if (memberships.length === 0) return;

          const now = new Date();
          const headers = ctx.headers as Headers | undefined;
          const ipAddress = extractIp(headers);
          const userAgent = extractUserAgent(headers);

          // Evaluate each ACTIVE membership. A single SSO-enforced org
          // (without an open break-glass window) is enough to reject —
          // otherwise the user could use password auth against an "easier"
          // membership and still have an active session that hits a
          // policy-locked org after a subsequent set-active call. Audit the
          // first blocking org and throw.
          let firstBreakGlass: {
            orgId: string;
            expiresAt: Date;
          } | null = null;

          for (const membership of memberships) {
            // In practice a ThorneAI org has at most one enabled SSO config
            // (one provider per org), but the schema allows multiple — be
            // defensive and check all of them.
            for (const config of membership.organization.ssoConfigs) {
              const decision = isBreakGlassActive(config, now);

              if (!decision.allow) {
                await emitAuditEvent({
                  event: "PASSWORD_LOGIN_BLOCKED",
                  organizationId: membership.organizationId,
                  actorId: user.id,
                  targetUserId: user.id,
                  ipAddress,
                  userAgent,
                  metadata: {
                    reason: "sso_required",
                  },
                });

                throw new APIError("FORBIDDEN", {
                  message: "This organization requires SSO sign-in.",
                  code: "SSO_REQUIRED",
                });
              }

              // Track the first break-glass-allow we see so we can audit it
              // after confirming every other membership also allows.
              if (
                decision.reason === "break_glass" &&
                !firstBreakGlass &&
                config.breakGlassActiveUntil
              ) {
                firstBreakGlass = {
                  orgId: membership.organizationId,
                  expiresAt: config.breakGlassActiveUntil,
                };
              }
            }
          }

          // If we got here, every org either has no enforcement or an active
          // break-glass window. If any were break-glass, the login IS
          // exceptional and is audited with `BREAK_GLASS_USED`.
          if (firstBreakGlass) {
            await emitAuditEvent({
              event: "BREAK_GLASS_USED",
              organizationId: firstBreakGlass.orgId,
              actorId: user.id,
              targetUserId: user.id,
              ipAddress,
              userAgent,
              metadata: {
                email: normalizedEmail,
                ipAddress,
                userAgent,
                organizationId: firstBreakGlass.orgId,
                breakGlassExpiresAt:
                  firstBreakGlass.expiresAt.toISOString(),
              },
            });
          }
        }),
      },
    ],
  },
});
