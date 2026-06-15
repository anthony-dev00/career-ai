import type { BetterAuthPlugin } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { config } from "../../../config";

/**
 * Minimal local mirror of better-auth's `OAuth2Tokens` shape.
 *
 * We can't import the real type from `@better-auth/core/oauth2` because the
 * `@better-auth/core` package is not a direct dependency of `@thorneai/auth`
 * (only `better-auth` is) and therefore its subpath exports are unreachable
 * from this workspace. `fetchCleverUserInfo` only depends on `accessToken`,
 * so shaping just that field keeps the helper testable without pulling in a
 * new dependency. If the upstream shape ever drifts, the inline callback in
 * `cleverPlugin()` — which is typed by better-auth itself — will flag it.
 */
type OAuth2Tokens = { accessToken?: string | undefined };

/**
 * ThorneAI Clever SSO — better-auth wrapper around `genericOAuth`.
 *
 * Clever (K-12 identity) exposes OAuth2 with several non-standard shapes that
 * this plugin handles:
 *
 *   1. Tokens are issued via HTTP Basic auth — `authentication: "basic"` here
 *      maps to better-auth's `client_secret_basic`.
 *   2. `/me` returns `{ data: { id }, links: [{ rel, uri }] }` and does NOT
 *      include email or name. We follow the `canonical` link to
 *      `/users/:id` (or `/teachers/:id`, etc., depending on account type).
 *   3. `/users/:id` returns `{ data: { email?, name: { first?, last? } } }`.
 *      Email is optional — Clever occasionally omits it for student accounts,
 *      so we fall back to `<cleverId>@clever.user` to keep the flow working.
 *   4. No scopes are included in the authorization URL. Clever's dashboard
 *      governs which SIS fields the app can read.
 *
 * Reference: https://dev.clever.com/reference/introduction
 */

// SSO provider fetch timeout (ms).
const FETCH_TIMEOUT_MS = 10_000;

/** Authorization endpoint — redirect target for the initial auth leg. */
export const CLEVER_AUTHORIZATION_URL = "https://clever.com/oauth/authorize";
/** Token endpoint — exchanges `code` for `access_token` via Basic auth. */
export const CLEVER_TOKEN_URL = "https://clever.com/oauth/tokens";
/** `/me` endpoint — returns `{ data: { id }, links: [{ rel, uri }] }`. */
export const CLEVER_ME_URL = "https://api.clever.com/v3.0/me";
/** Base URL for canonical links returned by `/me`. */
export const CLEVER_API_BASE = "https://api.clever.com";

/** Shape of `/me` — the canonical link points at `/users/:id` (or peer). */
export interface CleverMeResponse {
  data: { id: string };
  links: Array<{ rel: string; uri: string }>;
}

/**
 * Shape of `/users/:id` (or teacher/admin variants).
 *
 * `email` is optional because Clever occasionally omits it; `name` is
 * theoretically optional per the docs though populated for every production
 * account we've seen.
 */
export interface CleverUserResponse {
  data: {
    email?: string;
    name?: { first?: string; last?: string };
  };
}

/**
 * Two-step Clever profile fetch.
 *
 * Exported so unit tests can exercise it directly without spinning up the
 * full generic-oauth surface. See `test/unit/plugins/ba/clever.test.ts` for
 * the matrix of success, HTTP failure, and malformed-body cases.
 */
export async function fetchCleverUserInfo(
  tokens: OAuth2Tokens,
  options: { timeoutMs?: number } = {},
): Promise<{
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
}> {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const accessToken = tokens.accessToken;
  if (!accessToken) {
    throw new Error("Clever getUserInfo called without an access token");
  }

  // Step 1 — /me resolves the Clever id + the canonical link (account type
  // varies: students, teachers, admins, district-admins all hit different
  // sub-resources, so we defer to the canonical link).
  const meRes = await fetch(CLEVER_ME_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!meRes.ok) {
    throw new Error(`Clever /me failed: HTTP ${meRes.status}`);
  }
  const meBody = (await meRes.json()) as Partial<CleverMeResponse>;
  const cleverId = meBody.data?.id;
  if (!cleverId) {
    throw new Error("Clever /me failed: malformed body (missing data.id)");
  }
  const canonicalUri = meBody.links?.find((l) => l.rel === "canonical")?.uri;
  if (!canonicalUri) {
    throw new Error("Clever /me failed: missing canonical link");
  }
  // Validate canonicalUri starts with "/" to prevent path traversal or
  // scheme override (e.g. "//evil.com/...") from a compromised Clever API.
  if (!canonicalUri.startsWith("/")) {
    throw new Error(
      `Clever /me returned suspicious canonicalUri: ${canonicalUri.slice(0, 50)}`,
    );
  }

  // Step 2 — follow canonical link for email + name.
  const userRes = await fetch(`${CLEVER_API_BASE}${canonicalUri}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!userRes.ok) {
    throw new Error(`Clever /users failed: HTTP ${userRes.status}`);
  }
  const userBody = (await userRes.json()) as Partial<CleverUserResponse>;
  const userData = userBody.data ?? {};

  // When Clever omits the user's email we synthesize <id>@clever.user; downstream
  // verification-required gates must handle these synthetic addresses (password
  // recovery against them will fail).
  const email = userData.email ?? `${cleverId}@clever.user`;
  const emailVerified = Boolean(userData.email);

  const first = userData.name?.first ?? "";
  const last = userData.name?.last ?? "";
  const combined = `${first} ${last}`.trim();
  const name = combined.length > 0 ? combined : null;

  return {
    id: cleverId,
    email,
    name,
    emailVerified,
  };
}

/**
 * better-auth `genericOAuth` wrapper for Clever.
 */
export const cleverPlugin = (): BetterAuthPlugin =>
  genericOAuth({
    config: [
      {
        providerId: "clever",
        clientId: config.CLEVER_CLIENT_ID ?? "",
        clientSecret: config.CLEVER_CLIENT_SECRET ?? "",
        authorizationUrl: CLEVER_AUTHORIZATION_URL,
        tokenUrl: CLEVER_TOKEN_URL,
        redirectURI: config.CLEVER_REDIRECT_URI,
        // Clever's token endpoint expects HTTP Basic auth (base64
        // clientId:secret), not form-body credentials.
        authentication: "basic",
        // Intentionally empty — Clever's dashboard governs SIS read permissions.
        scopes: [],
        getUserInfo: async (tokens) => {
          const info = await fetchCleverUserInfo(tokens);
          return {
            id: info.id,
            email: info.email,
            name: info.name ?? undefined,
            emailVerified: info.emailVerified,
          };
        },
      },
    ],
  });
