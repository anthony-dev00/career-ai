import { NextResponse } from "next/server";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  deleteBaProviderMirror,
  mirrorSsoConfigToBaProvider,
} from "@/lib/sso/ba-mirror";
import {
  updateSsoConfigSchema,
  validateMergedOidcFields,
} from "@/lib/sso/config-schema";

type RouteContext = { params: Promise<{ configId: string }> };

/**
 * Org-admin self-serve config endpoint for a single SsoConfig.
 *
 * Cross-org access is rejected with 403 — if the configId belongs to a
 * different organization than the caller's session, we throw the standard
 * org-admin error rather than 404 to keep the wire shape consistent with
 * the org-admin family of routes.
 */

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const config = await prisma.ssoConfig.findUnique({
      where: { id: configId },
      include: {
        domainLinks: true,
        roleMappings: true,
        certificates: true,
      },
    });

    if (!config) {
      return NextResponse.json({ error: "SSO config not found." }, { status: 404 });
    }
    if (config.organizationId !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    const { clientSecret: _secret, ...safeConfig } = config;
    return NextResponse.json({ config: safeConfig });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load SSO config.",
      logTag: "[organization/sso/config/:configId][GET]",
    });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const existing = await prisma.ssoConfig.findUnique({ where: { id: configId } });
    if (!existing) {
      return NextResponse.json({ error: "SSO config not found." }, { status: 404 });
    }
    if (existing.organizationId !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    const parsed = updateSsoConfigSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    const validationError = validateMergedOidcFields(existing, parsed.data);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const updated = await prisma.ssoConfig.update({
      where: { id: configId },
      data: parsed.data,
    });

    // Recompute the @better-auth/sso JSON config columns on SsoConfig.
    await mirrorSsoConfigToBaProvider(updated.id);

    void emitAuditEvent({
      event: "SSO_CONFIG_UPDATED",
      organizationId,
      actorId: callerUserId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: {
        configId: updated.id,
        provider: updated.provider,
        diff: parsed.data,
      },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] SSO_CONFIG_UPDATED emit failed",
      ),
    );

    const { clientSecret: _secret, ...safeConfig } = updated;
    return NextResponse.json({ config: safeConfig });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update SSO config.",
      logTag: "[organization/sso/config/:configId][PUT]",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const existing = await prisma.ssoConfig.findUnique({ where: { id: configId } });
    if (!existing) {
      return NextResponse.json({ error: "SSO config not found." }, { status: 404 });
    }
    if (existing.organizationId !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    await prisma.ssoConfig.delete({ where: { id: configId } });

    // No-op delete hook (kept for symmetry with the create/update flows).
    await deleteBaProviderMirror(configId);

    void emitAuditEvent({
      event: "SSO_CONFIG_DELETED",
      organizationId,
      actorId: callerUserId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: { configId, provider: existing.provider },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] SSO_CONFIG_DELETED emit failed",
      ),
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete SSO config.",
      logTag: "[organization/sso/config/:configId][DELETE]",
    });
  }
}
