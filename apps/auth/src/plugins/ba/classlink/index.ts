import type { BetterAuthPlugin } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { config } from "../../../config";

/**
 * Minimal local mirror of better-auth's `OAuth2Tokens` shape.
 *
 * See `../clever/index.ts` for the rationale — `@better-auth/core` is not a
 * direct dependency of this workspace, so its subpath types are unreachable.
 * `fetchClassLinkUserInfo` only reads `accessToken`, so we type just that.
 */
type OAuth2Tokens = { accessToken?: string | undefined };

/**
 * ThorneAI ClassLink SSO — better-auth wrapper around `genericOAuth`.
 *
 * ClassLink's OAuth2 flow is straightforward relative to Clever:
 *
 *   1. Token endpoint uses `client_secret_post` (form-encoded credentials in
 *      the body). better-auth's `authentication: "post"` picks this mode.
 *   2. `profile oneroster` scope. `profile` gives email + name; `oneroster`
 *      exposes the stable `SourcedId` we prefer as the external identity key
 *      when available.
 *   3. `/v2/my/info` returns a flat payload: `{ UserId, Email, FirstName,
 *      LastName, Role?, SourcedId?, DisplayName? }`. No wrapping envelope.
 *   4. Prefer `SourcedId` as the provider user id when ClassLink supplies it
 *      — it's the OneRoster-stable id the SIS owns and survives ClassLink
 *      internal renumbering. Fall back to `UserId` otherwise.
 *
 * Reference: https://support.classlink.com/hc/en-us/articles/6081470977431
 */

/** Authorization endpoint — redirect target for the initial auth leg. */
export const CLASSLINK_AUTHORIZATION_URL =
  "https://launchpad.classlink.com/oauth2/v2/auth";
/** Token endpoint — exchanges `code` for `access_token` via form-post auth. */
export const CLASSLINK_TOKEN_URL =
  "https://launchpad.classlink.com/oauth2/v2/token";
/** UserInfo endpoint — returns a flat user profile object. */
export const CLASSLINK_USERINFO_URL = "https://nodeapi.classlink.com/v2/my/info";

/** Flat payload returned by `GET /v2/my/info`. */
export interface ClassLinkUserInfoResponse {
  UserId: string;
  Email: string;
  FirstName: string;
  LastName: string;
  Role?: string;
  SourcedId?: string;
  DisplayName?: string;
}

/**
 * Single-call ClassLink profile fetch.
 *
 * Exported so unit tests can exercise it directly without spinning up the
 * full generic-oauth surface.
 */
export async function fetchClassLinkUserInfo(
  tokens: OAuth2Tokens,
  options: { timeoutMs?: number } = {},
): Promise<{
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  role: string | null;
}> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const accessToken = tokens.accessToken;
  if (!accessToken) {
    throw new Error("ClassLink getUserInfo called without an access token");
  }

  const res = await fetch(CLASSLINK_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`ClassLink userinfo failed: HTTP ${res.status}`);
  }
  const body = (await res.json()) as Partial<ClassLinkUserInfoResponse>;
  if (!body.Email) {
    throw new Error("ClassLink userinfo failed: missing Email");
  }

  // Prefer SourcedId (OneRoster-stable) as the external identity id when
  // present.
  const id = body.SourcedId ?? body.UserId;
  if (!id) {
    throw new Error("ClassLink userinfo failed: missing UserId / SourcedId");
  }

  const combined =
    body.DisplayName ??
    `${body.FirstName ?? ""} ${body.LastName ?? ""}`.trim();
  const name = combined.length > 0 ? combined : null;

  return {
    id,
    email: body.Email,
    name,
    // ClassLink emails come from the SIS/OneRoster — treat as attested.
    emailVerified: true,
    role: body.Role ?? null,
  };
}

/**
 * better-auth `genericOAuth` wrapper for ClassLink.
 */
export const classlinkPlugin = (): BetterAuthPlugin =>
  genericOAuth({
    config: [
      {
        providerId: "classlink",
        clientId: config.CLASSLINK_CLIENT_ID ?? "",
        clientSecret: config.CLASSLINK_CLIENT_SECRET ?? "",
        authorizationUrl: CLASSLINK_AUTHORIZATION_URL,
        tokenUrl: CLASSLINK_TOKEN_URL,
        redirectURI: config.CLASSLINK_REDIRECT_URI,
        // Form-encoded credentials in the token request body.
        authentication: "post",
        // `profile` → email + name; `oneroster` → SourcedId + Role.
        scopes: ["profile", "oneroster"],
        getUserInfo: async (tokens) => {
          const info = await fetchClassLinkUserInfo(tokens);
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
