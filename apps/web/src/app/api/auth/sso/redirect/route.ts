import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import {
  BA_SSO_PREFIX,
  buildAuthorizeUrl,
  OAUTH2_BA_PREFIX,
} from "@/lib/sso/provider-paths";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  buildBetterAuthProxyHeaders,
  forwardSetCookies,
} from "@/lib/auth/better-auth-proxy";

function getRequestCookieHeader(request: Request): string {
  const cookieHeader = request.headers.get("cookie");
  if (cookieHeader) return cookieHeader;

  const nextCookies = (
    request as Request & {
      cookies?: { getAll?: () => Array<{ name: string; value: string }> };
    }
  ).cookies;
  return (
    nextCookies
      ?.getAll?.()
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ") ?? ""
  );
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const ssoConfigId = url.searchParams.get("ssoConfigId");
    const rawCallback = url.searchParams.get("callbackPath") ?? "/dashboard";
    // Reject anything that could resolve to an external URL:
    // - must start with "/"
    // - no protocol schemes ("://")
    // - no protocol-relative ("//")
    // - no backslash (some parsers treat "\" like "/")
    // - no encoded characters that could bypass checks
    if (
      !rawCallback.startsWith("/") ||
      rawCallback.includes("://") ||
      rawCallback.startsWith("//") ||
      rawCallback.includes("\\")
    ) {
      return NextResponse.json(
        { error: "Invalid callback path." },
        { status: 400 },
      );
    }
    // Normalize the path through URL constructor to collapse traversals
    // and encoded sequences, then verify it stayed on the same origin.
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    let callbackPath: string;
    try {
      const normalized = new URL(rawCallback, appUrl);
      // Ensure the resolved URL is still on our origin
      if (normalized.origin !== new URL(appUrl).origin) {
        return NextResponse.json(
          { error: "Invalid callback path." },
          { status: 400 },
        );
      }
      callbackPath = normalized.pathname + normalized.search;
    } catch {
      return NextResponse.json(
        { error: "Invalid callback path." },
        { status: 400 },
      );
    }

    if (!ssoConfigId) {
      return NextResponse.json(
        { error: "ssoConfigId query param is required." },
        { status: 400 },
      );
    }

    const config = await prisma.ssoConfig.findUnique({
      where: { id: ssoConfigId },
      select: { id: true, provider: true, enabled: true },
    });

    if (!config || !config.enabled) {
      return NextResponse.json(
        { error: "SSO configuration not found or disabled." },
        { status: 404 },
      );
    }

    const authAppUrl = process.env.AUTH_APP_URL;
    if (!authAppUrl) {
      return NextResponse.json(
        { error: "Auth service not configured." },
        { status: 503 },
      );
    }

    const redirectUrl = `${appUrl}${callbackPath}`;
    const cookieHeader = getRequestCookieHeader(request);

    const authorizeUrl = buildAuthorizeUrl(
      authAppUrl,
      config.provider,
      config.id,
      redirectUrl,
    );

    // ba-sso sentinel — SAML request through @better-auth/sso.
    // POST to /api/auth/sign-in/sso with { providerId, callbackURL }, expect
    // back { url, redirect }, then 302 the user to the upstream IdP.
    if (authorizeUrl.startsWith(BA_SSO_PREFIX)) {
      const sentinel = authorizeUrl.slice(BA_SSO_PREFIX.length);
      const [providerId, qs] = sentinel.split("?");
      const callbackURL = new URLSearchParams(qs ?? "").get("callbackURL");
      try {
        const upstream = await fetch(`${authAppUrl}/api/auth/sign-in/sso`, {
          method: "POST",
          headers: buildBetterAuthProxyHeaders(request, {
            "content-type": "application/json",
            cookie: cookieHeader,
          }),
          body: JSON.stringify({
            providerId,
            callbackURL: callbackURL ?? redirectUrl,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!upstream.ok) {
          logger.error(
            { status: upstream.status, providerId },
            "[auth/sso/redirect] better-auth /sign-in/sso returned error",
          );
          return NextResponse.json(
            { error: "Unable to initiate SSO login." },
            { status: 502 },
          );
        }
        const body = (await upstream.json().catch(() => null)) as {
          url?: string;
          redirect?: boolean;
        } | null;
        if (!body?.url || typeof body.url !== "string") {
          logger.error(
            { providerId },
            "[auth/sso/redirect] better-auth /sign-in/sso returned no url",
          );
          return NextResponse.json(
            { error: "Unable to initiate SSO login." },
            { status: 502 },
          );
        }
        const response = NextResponse.redirect(body.url, 302);
        return forwardSetCookies(upstream, response);
      } catch (err) {
        logger.error(
          { err, providerId },
          "[auth/sso/redirect] better-auth /sign-in/sso network error",
        );
        return NextResponse.json(
          { error: "Auth service unavailable." },
          { status: 503 },
        );
      }
    }

    // ba-oauth2 sentinel — Clever/ClassLink request through better-auth's
    // genericOAuth plugin. better-auth's /sign-in/oauth2 is a POST endpoint
    // that returns `{ url }`; we POST server-side and 302 the user to the
    // upstream authorize URL.
    if (authorizeUrl.startsWith(OAUTH2_BA_PREFIX)) {
      const sentinel = authorizeUrl.slice(OAUTH2_BA_PREFIX.length);
      const [providerId, qs] = sentinel.split("?");
      const callbackURL = new URLSearchParams(qs ?? "").get("callbackURL");
      try {
        const upstream = await fetch(`${authAppUrl}/api/auth/sign-in/oauth2`, {
          method: "POST",
          headers: buildBetterAuthProxyHeaders(request, {
            "content-type": "application/json",
            cookie: cookieHeader,
          }),
          body: JSON.stringify({
            providerId,
            callbackURL: callbackURL ?? redirectUrl,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!upstream.ok) {
          logger.error(
            { status: upstream.status, providerId },
            "[auth/sso/redirect] better-auth /sign-in/oauth2 returned error",
          );
          return NextResponse.json(
            { error: "Unable to initiate SSO login." },
            { status: 502 },
          );
        }
        const body = (await upstream.json().catch(() => null)) as {
          url?: string;
          redirect?: boolean;
        } | null;
        if (!body?.url || typeof body.url !== "string") {
          logger.error(
            { providerId },
            "[auth/sso/redirect] better-auth /sign-in/oauth2 returned no url",
          );
          return NextResponse.json(
            { error: "Unable to initiate SSO login." },
            { status: 502 },
          );
        }
        const response = NextResponse.redirect(body.url, 302);
        return forwardSetCookies(upstream, response);
      } catch (err) {
        logger.error(
          { err, providerId },
          "[auth/sso/redirect] better-auth /sign-in/oauth2 network error",
        );
        return NextResponse.json(
          { error: "Auth service unavailable." },
          { status: 503 },
        );
      }
    }

    return NextResponse.redirect(authorizeUrl, 302);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to initiate SSO login.",
      logTag: "[auth/sso/redirect]",
    });
  }
}
