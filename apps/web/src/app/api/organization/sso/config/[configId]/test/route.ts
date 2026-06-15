import { NextResponse } from "next/server";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import {
  requireOrgAdmin,
  OrgAdminRequiredError,
} from "@/lib/auth/require-org-admin";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Org-admin SSO test-connection endpoint.
 *
 * Validates that the configured IdP endpoint is reachable and returns a
 * recognizable shape WITHOUT initiating a real sign-in. Use this from the
 * setup wizard so operators can verify their config before flipping
 * `enabled`.
 *
 *   - SAML: fetch idpMetadataUrl, expect XML containing <EntityDescriptor>.
 *   - OIDC: fetch issuerUrl + "/.well-known/openid-configuration", expect
 *           JSON with `issuer` and `authorization_endpoint` keys.
 *
 * Force-scopes the configId to the caller's session org — cross-org access
 * returns 403 (not 404) to keep the wire shape consistent with the rest of
 * the org-admin SSO family.
 *
 * Returns:
 *   200 { ok: true,  details } on a successful probe
 *   400 { ok: false, error }   on a probe failure
 *   403                        on auth / cross-org failures
 *   404                        if the configId doesn't exist anywhere
 */

type RouteContext = { params: Promise<{ configId: string }> };

const PROBE_TIMEOUT_MS = 10_000;

/**
 * Reject URLs that resolve to private, loopback, or link-local IPs.
 *
 * Prevents an org-admin from using the SSO test endpoint as an SSRF
 * vector to probe internal infrastructure (cloud metadata, localhost
 * services, RFC-1918 hosts).
 */
function assertPublicUrl(raw: string): void {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid URL");
  }

  // Block non-HTTP(S) schemes outright.
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Blocked scheme: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.toLowerCase();

  // Loopback
  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname.endsWith(".localhost")
  ) {
    throw new Error("Blocked: loopback address");
  }

  // AWS / GCP / Azure metadata endpoints
  if (hostname === "169.254.169.254" || hostname === "metadata.google.internal") {
    throw new Error("Blocked: cloud metadata endpoint");
  }

  // RFC-1918, RFC-6598 (CGNAT), link-local, and other private ranges.
  // We check dotted-quad patterns — DNS-resolved IPs are handled by the
  // runtime's own fetch restrictions in production (e.g. Node 20+'s
  // --dns-result-order and container egress policies), but we block the
  // most common literal forms here as defense-in-depth.
  const ipv4Match = hostname.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 10 ||                           // 10.0.0.0/8
      (a === 172 && b >= 16 && b <= 31) ||  // 172.16.0.0/12
      (a === 192 && b === 168) ||           // 192.168.0.0/16
      (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 (CGNAT)
      (a === 169 && b === 254) ||           // 169.254.0.0/16 (link-local)
      a === 0 ||                            // 0.0.0.0/8
      a === 127                             // 127.0.0.0/8
    ) {
      throw new Error("Blocked: private/reserved IP range");
    }
  }
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  assertPublicUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      // Avoid pulling cookies / auth from the user's browser context.
      cache: "no-store",
      redirect: "follow",
    });
  } finally {
    clearTimeout(timer);
  }
}

type ProbeResult =
  | { ok: true; details: Record<string, unknown> }
  | { ok: false; error: string };

async function probeOidc(issuerUrl: string): Promise<ProbeResult> {
  const trimmed = issuerUrl.replace(/\/+$/, "");
  const discoveryUrl = `${trimmed}/.well-known/openid-configuration`;
  let response: Response;
  try {
    response = await fetchWithTimeout(discoveryUrl);
  } catch (err) {
    return {
      ok: false,
      error: `Discovery fetch failed: ${err instanceof Error ? err.message : "unknown error"}`,
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: `Discovery URL returned HTTP ${response.status}.`,
    };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      error: "Discovery URL did not return valid JSON.",
    };
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    typeof (payload as { issuer?: unknown }).issuer !== "string" ||
    typeof (payload as { authorization_endpoint?: unknown })
      .authorization_endpoint !== "string"
  ) {
    return {
      ok: false,
      error:
        "Discovery JSON missing required keys (issuer, authorization_endpoint).",
    };
  }
  const cfg = payload as {
    issuer: string;
    authorization_endpoint: string;
    token_endpoint?: string;
    jwks_uri?: string;
  };
  return {
    ok: true,
    details: {
      protocol: "OIDC",
      discoveryUrl,
      issuer: cfg.issuer,
      authorizationEndpoint: cfg.authorization_endpoint,
      tokenEndpoint: cfg.token_endpoint ?? null,
      jwksUri: cfg.jwks_uri ?? null,
    },
  };
}

async function probeSaml(metadataUrl: string): Promise<ProbeResult> {
  let response: Response;
  try {
    response = await fetchWithTimeout(metadataUrl);
  } catch (err) {
    return {
      ok: false,
      error: `Metadata fetch failed: ${err instanceof Error ? err.message : "unknown error"}`,
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: `Metadata URL returned HTTP ${response.status}.`,
    };
  }
  const body = await response.text();
  // Accept both <EntityDescriptor …> and <md:EntityDescriptor …> — both
  // appear in the wild depending on whether the IdP serializes with a
  // namespace prefix.
  if (!/<(?:[a-zA-Z][\w-]*:)?EntityDescriptor[\s>]/.test(body)) {
    return {
      ok: false,
      error: "Metadata response did not look like SAML XML (no EntityDescriptor element).",
    };
  }
  return {
    ok: true,
    details: {
      protocol: "SAML",
      metadataUrl,
      bytes: body.length,
    },
  };
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const config = await prisma.ssoConfig.findUnique({
      where: { id: configId },
      select: {
        id: true,
        organizationId: true,
        protocol: true,
        issuerUrl: true,
        idpMetadataUrl: true,
      },
    });

    if (!config) {
      return NextResponse.json(
        { ok: false, error: "SSO config not found." },
        { status: 404 },
      );
    }
    if (config.organizationId !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    let result: ProbeResult;
    if (config.protocol === "OIDC") {
      if (!config.issuerUrl) {
        return NextResponse.json(
          { ok: false, error: "OIDC issuerUrl is not configured." },
          { status: 400 },
        );
      }
      result = await probeOidc(config.issuerUrl);
    } else {
      if (!config.idpMetadataUrl) {
        return NextResponse.json(
          { ok: false, error: "SAML idpMetadataUrl is not configured." },
          { status: 400 },
        );
      }
      result = await probeSaml(config.idpMetadataUrl);
    }

    void emitAuditEvent({
      event: "SSO_TEST_CONNECTION",
      organizationId,
      actorId: callerUserId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: result.ok
        ? { configId, success: true }
        : { configId, success: false, error: result.error },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] SSO_TEST_CONNECTION emit failed",
      ),
    );

    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to test SSO connection.",
      logTag: "[organization/sso/config/:configId/test][POST]",
    });
  }
}
