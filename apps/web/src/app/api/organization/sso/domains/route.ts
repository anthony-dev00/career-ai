import { NextResponse } from "next/server";
import { z } from "zod";

import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

const createDomainSchema = z.object({
  domain: z
    .string()
    .min(3)
    .max(253)
    .regex(
      /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i,
      "Invalid domain format",
    ),
  ssoConfigId: z.string().min(1).optional(),
});

/**
 * Org-admin self-serve domain endpoints. Mirrors `/api/admin/sso/domains`
 * but force-scopes orgId from the session and passes it through to the
 * auth-app handler. Body's `organizationId` is IGNORED — session is the
 * source of truth.
 */

export async function GET() {
  try {
    const { organizationId } = await requireOrgAdmin();

    const authResponse = await proxyToAuth(
      `/api/domains?organizationId=${encodeURIComponent(organizationId)}`,
      { method: "GET" },
    );

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to list SSO domains.",
      logTag: "[organization/sso/domains][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const { organizationId } = await requireOrgAdmin();

    const raw = await request.json().catch(() => ({}));
    const parsed = createDomainSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload — a valid domain is required." },
        { status: 400 },
      );
    }

    const authResponse = await proxyToAuth("/api/domains", {
      method: "POST",
      // Force-scope organizationId from the session. Defense-in-depth: a
      // malicious org-admin shouldn't be able to claim a domain for a
      // different organization.
      body: { ...parsed.data, organizationId },
    });

    const data = await authResponse.json();
    return NextResponse.json(data, { status: authResponse.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to claim SSO domain.",
      logTag: "[organization/sso/domains][POST]",
    });
  }
}
