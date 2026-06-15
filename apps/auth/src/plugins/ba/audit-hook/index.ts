import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { prisma } from "@thorneai/db";
import type { AuditEvent } from "@thorneai/types/audit";
import { emitAuditEvent } from "../../../lib/audit";
import { logger } from "../../../lib/logger";

/**
 * Write auth-lifecycle events (login success/failure, signup, logout) to
 * `SsoAuditLog` after better-auth processes the request.
 *
 * The enum members `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`,
 * `AUTH_SIGNUP_SUCCESS`, and `AUTH_LOGOUT_SUCCESS` are the concrete
 * taxonomy used for native (password) auth, parallel to the existing
 * SSO-scoped members (`SSO_LOGIN_SUCCESS`, etc.). Signup failures are
 * intentionally NOT audited — they are typically validation noise
 * (weak password, duplicate email) and would bloat the log.
 */

/**
 * Map of (endpoint path, success boolean) → enum value. Paths not present
 * here (or present with `event: null`) are no-ops.
 *
 * SCIM token mint/revoke flows through the @better-auth/scim plugin —
 * `/scim/generate-token` (create) and `/scim/delete-provider-connection`
 * (revoke). The plugin has no rotate endpoint; rotation in the UI is
 * "delete + create" so it surfaces as two audit rows in sequence.
 *
 * SCIM user deprovision (`DELETE /scim/v2/Users/:userId`) is handled
 * separately because the path is shared with GET/PUT/PATCH for the same
 * resource — we discriminate by HTTP method below rather than wedging a
 * `(path, method, success)` shape into this table.
 */
const EVENT_MAP: ReadonlyArray<{
  path: string;
  success: boolean;
  event: AuditEvent | null;
}> = [
  { path: "/sign-in/email", success: true, event: "AUTH_LOGIN_SUCCESS" },
  { path: "/sign-in/email", success: false, event: "AUTH_LOGIN_FAILED" },
  { path: "/sign-up/email", success: true, event: "AUTH_SIGNUP_SUCCESS" },
  // Signup failures are validation noise; skip.
  { path: "/sign-up/email", success: false, event: null },
  { path: "/sign-out", success: true, event: "AUTH_LOGOUT_SUCCESS" },
  { path: "/scim/generate-token", success: true, event: "SCIM_TOKEN_CREATED" },
  { path: "/scim/generate-token", success: false, event: null },
  {
    path: "/scim/delete-provider-connection",
    success: true,
    event: "SCIM_TOKEN_REVOKED",
  },
  {
    path: "/scim/delete-provider-connection",
    success: false,
    event: null,
  },
];

/**
 * SCIM user resource path. better-auth's router uses templated path
 * matching, so `ctx.path` for any of GET/PUT/PATCH/DELETE on this
 * resource is the same string — method discrimination happens below.
 */
const SCIM_USER_RESOURCE_PATH = "/scim/v2/Users/:userId";

/** Paths this plugin hooks. Exposed for matcher use and for tests. */
export const AUDITED_PATHS = Array.from(
  new Set([
    ...EVENT_MAP.map((e) => e.path),
    SCIM_USER_RESOURCE_PATH,
  ]),
);

/**
 * Pure classifier: given an endpoint path and whether the better-auth
 * handler produced a session, return the `SsoAuditEvent` value that should
 * be logged (or `null` if the path is not audited by this plugin or the
 * (path, success) pair is intentionally ignored, e.g. signup failures).
 */
export function determineAuditEvent(
  path: string,
  success: boolean,
): AuditEvent | null {
  const hit = EVENT_MAP.find((e) => e.path === path && e.success === success);
  return hit?.event ?? null;
}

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

export const auditHook = (): BetterAuthPlugin => ({
  id: "thorneai-audit-hook",
  hooks: {
    after: [
      {
        matcher: (ctx) =>
          typeof ctx.path === "string" && AUDITED_PATHS.includes(ctx.path),
        handler: createAuthMiddleware(async (ctx) => {
          const path = ctx.path;
          if (!path) return;

          // Success detection is per-endpoint because better-auth surfaces
          // the signal differently:
          //   - /sign-in/email, /sign-up/email: `ctx.context.newSession`
          //     is populated iff the handler successfully created a session.
          //     Bad credentials short-circuit via APIError which is caught
          //     BEFORE the after-hook runs, so `newSession` is null in that
          //     path and we can classify it as failure.
          //   - /sign-out: no `newSession` is created. Instead, better-auth
          //     stores the handler's response on `ctx.context.returned`.
          //     A successful sign-out returns `{ success: true }`.
          //   - /scim/*: APIError on auth/validation failures short-circuits
          //     before the after-hook fires. If we're here, the plugin
          //     accepted the request — treat as success.
          const authCtx = ctx.context as {
            newSession?: { user?: { id?: string } } | null;
            session?: { user?: { id?: string } } | null;
            returned?: unknown;
            scimProvider?: {
              providerId?: string | null;
              organizationId?: string | null;
              userId?: string | null;
            } | null;
          };
          const headers = ctx.headers as Headers | undefined;

          // SCIM user resource (DELETE /scim/v2/Users/:userId) is a
          // separate dispatch because the path string is shared across
          // GET/PUT/PATCH/DELETE for the same resource. We early-return
          // for non-DELETE methods so the rest of the handler — which is
          // shaped around the (path, success boolean) lookup — only sees
          // paths it knows about.
          if (path === SCIM_USER_RESOURCE_PATH) {
            const method = (
              (ctx as unknown as { method?: string }).method ??
              (ctx as unknown as { request?: { method?: string } }).request
                ?.method ??
              ""
            ).toUpperCase();
            if (method !== "DELETE") return;

            // ctx.params is whatever the better-auth router parsed from the
            // templated path. The deleted user's id lives at `:userId`.
            const params = (ctx as unknown as { params?: { userId?: string } })
              .params;
            const targetUserId = params?.userId ?? null;
            if (!targetUserId) {
              logger.warn(
                "SCIM DELETE audit hook: missing :userId param, skipping",
              );
              return;
            }

            const scimProvider = authCtx.scimProvider ?? null;
            const actorId = scimProvider?.userId ?? null;
            const organizationId = scimProvider?.organizationId ?? null;
            const providerId = scimProvider?.providerId ?? null;

            try {
              await emitAuditEvent({
                event: "USER_DEPROVISIONED",
                organizationId,
                actorId,
                targetUserId,
                ipAddress: extractIp(headers),
                userAgent: extractUserAgent(headers),
                metadata: {
                  source: "scim",
                  ...(providerId ? { providerId } : {}),
                },
              });
            } catch (err) {
              logger.error(
                { err, targetUserId, providerId },
                "SCIM DELETE audit hook: failed to emit USER_DEPROVISIONED",
              );
            }
            return;
          }

          const newSession = authCtx.newSession ?? null;
          const returned = authCtx.returned;
          const isScimPath = path.startsWith("/scim/");
          const success = isScimPath
            ? true
            : path === "/sign-out"
              ? typeof returned === "object" &&
                returned !== null &&
                (returned as { success?: unknown }).success === true
              : newSession !== null;

          const event = determineAuditEvent(path, success);
          if (!event) {
            // No event for this (path, success) pair (e.g. signup failure).
            return;
          }

          const body = ctx.body as
            | {
                email?: unknown;
                providerId?: unknown;
                organizationId?: unknown;
              }
            | undefined;
          const email =
            typeof body?.email === "string" ? body.email : undefined;

          // On AUTH_LOGIN_FAILED the better-auth handler short-circuits before
          // a session exists, so `newSession` is null and we lose the userId
          // pivot that brute-force / failed-login dashboards need. Look the
          // email up directly in Prisma (case-insensitive, matching
          // better-auth's own sign-in semantics — see plugins/ba/break-glass
          // for the same pattern). If the email doesn't map to a real user
          // we leave userId null, which is correct: we don't want to leak
          // existence into the audit row.
          let userId: string | null = newSession?.user?.id ?? null;
          if (
            userId === null &&
            event === "AUTH_LOGIN_FAILED" &&
            email
          ) {
            const normalizedEmail = email.toLowerCase();
            const user = await prisma.user.findFirst({
              where: { email: normalizedEmail },
              select: { id: true },
            });
            userId = user?.id ?? null;
          }

          // SCIM emissions need the org/provider context, and the actor is
          // the session user (admin / org-admin who minted/revoked).
          if (isScimPath) {
            const sessionUserId = authCtx.session?.user?.id ?? null;
            const providerId =
              typeof body?.providerId === "string" ? body.providerId : null;
            const organizationId =
              typeof body?.organizationId === "string"
                ? body.organizationId
                : null;
            await emitAuditEvent({
              event,
              organizationId,
              actorId: sessionUserId,
              targetUserId: null,
              ipAddress: extractIp(headers),
              userAgent: extractUserAgent(headers),
              metadata: {
                ...(providerId ? { providerId } : {}),
              },
            });
            return;
          }

          await emitAuditEvent({
            event,
            organizationId: null,
            actorId: newSession?.user?.id ?? null,
            targetUserId: userId,
            ipAddress: extractIp(headers),
            userAgent: extractUserAgent(headers),
            metadata: {
              method: "password",
              ...(email ? { email } : {}),
            },
          });
        }),
      },
    ],
  },
});
