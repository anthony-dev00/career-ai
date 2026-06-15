/**
 * Maps SsoProvider enum values to apps/auth SSO authorize URL paths.
 *
 *   - GOOGLE_OIDC / MICROSOFT_OIDC / OKTA_OIDC / GENERIC_SAML:
 *     resolved via @better-auth/sso. Returns the `BA_SSO_PREFIX` sentinel;
 *     the `/api/auth/sso/redirect` handler POSTs to `/api/auth/sign-in/sso`
 *     and 302s to the returned authorize URL.
 *   - CLEVER / CLASSLINK: resolved via better-auth's `genericOAuth` plugin
 *     using the `OAUTH2_BA_PREFIX` sentinel.
 */

type AuthorizeUrlBuilder = (configId: string, redirectUrl: string) => string;

/**
 * Sentinel marker for OAuth2 providers handled via better-auth genericOAuth.
 * The redirect handler translates this into a POST flow rather than a 302.
 */
export const OAUTH2_BA_PREFIX = "ba-oauth2:";

/**
 * Sentinel marker for providers handled via @better-auth/sso. The redirect
 * handler POSTs to `/api/auth/sign-in/sso` with `{ providerId, callbackURL }`
 * and 302s to the returned `url`.
 */
export const BA_SSO_PREFIX = "ba-sso:";

const baSsoBuilder: AuthorizeUrlBuilder = (configId, redirectUrl) =>
  `${BA_SSO_PREFIX}${configId}?callbackURL=${encodeURIComponent(redirectUrl)}`;

const baOauth2Builder =
  (providerId: "clever" | "classlink"): AuthorizeUrlBuilder =>
  (_configId, redirectUrl) =>
    `${OAUTH2_BA_PREFIX}${providerId}?callbackURL=${encodeURIComponent(redirectUrl)}`;

export const SSO_AUTHORIZE_BUILDERS: Record<string, AuthorizeUrlBuilder> = {
  GOOGLE_OIDC: baSsoBuilder,
  MICROSOFT_OIDC: baSsoBuilder,
  OKTA_OIDC: baSsoBuilder,
  CLEVER: baOauth2Builder("clever"),
  CLASSLINK: baOauth2Builder("classlink"),
  GENERIC_SAML: baSsoBuilder,
};

export function buildAuthorizeUrl(
  authAppUrl: string,
  provider: string,
  configId: string,
  redirectUrl: string,
): string {
  const builder = SSO_AUTHORIZE_BUILDERS[provider];
  if (!builder) {
    throw new Error(`Unsupported SSO provider: ${provider}`);
  }
  const built = builder(configId, redirectUrl);
  // Sentinels stay relative — redirect handler dispatches separately.
  if (built.startsWith(OAUTH2_BA_PREFIX) || built.startsWith(BA_SSO_PREFIX)) {
    return built;
  }
  return `${authAppUrl}${built}`;
}

export function providerLabel(provider: string): string {
  const labels: Record<string, string> = {
    GOOGLE_OIDC: "Google",
    MICROSOFT_OIDC: "Microsoft",
    OKTA_OIDC: "Okta",
    GENERIC_SAML: "SAML",
    CLEVER: "Clever",
    CLASSLINK: "ClassLink",
  };
  return labels[provider] ?? provider;
}
