import { cookies } from "next/headers";

// Admin session reads ride on the unified RS256 `access_token` cookie via
// `verifyAccessToken`; the `isAdmin` claim is the discriminator. The literal
// "admin_token" cookie name is no longer exported, but `clearAuthCookies`
// still deletes it as a cleanup for browsers holding stale values.
export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";
export const LEGACY_USER_COOKIE = "user_token";
export const LEGACY_AUTH_COOKIE = "auth_token";

export function isSecure() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (baseUrl?.startsWith("https://")) return true;
  return process.env.NODE_ENV === "production" && !baseUrl?.startsWith("http://");
}

/**
 * Clear user-side auth cookies. Used on logout and auth failures.
 * Clears both new and legacy cookie names.
 * For admin cookies, use clearAuthCookies("admin") from @/lib/auth.
 */
export async function clearUserAuthCookies() {
  const store = await cookies();
  // Delete cookies using the same path they were set with — Next's
  // cookies.delete(name) uses path "/" by default, which fails to remove
  // a cookie scoped to "/api/auth" (refresh token).
  store.delete({ name: ACCESS_TOKEN_COOKIE, path: "/" });
  store.delete({ name: REFRESH_TOKEN_COOKIE, path: "/" });
  // Refresh token was briefly scoped to "/api/auth" in older builds; clear that too.
  store.delete({ name: REFRESH_TOKEN_COOKIE, path: "/api/auth" });
  store.delete({ name: LEGACY_USER_COOKIE, path: "/" });
  store.delete({ name: LEGACY_AUTH_COOKIE, path: "/" });
}

export async function getAccessTokenFromCookies(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
}
