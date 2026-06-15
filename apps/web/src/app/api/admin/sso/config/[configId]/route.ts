import { NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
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

async function findConfigOr404(configId: string) {
  const config = await prisma.ssoConfig.findUnique({ where: { id: configId } });
  if (!config) {
    return null;
  }
  const admin = await requireAdminPermission(
    PERMISSIONS.SSO_MANAGE,
    config.organizationId,
  );
  return { admin, config };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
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
    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, config.organizationId);

    const { clientSecret: _secret, ...safeConfig } = config;
    return NextResponse.json({ config: safeConfig });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load SSO config.",
      logTag: "[admin/sso/config/:configId][GET]",
    });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const access = await findConfigOr404(configId);
    if (!access) {
      return NextResponse.json({ error: "SSO config not found." }, { status: 404 });
    }
    const { admin, config: existing } = access;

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

    await mirrorSsoConfigToBaProvider(updated.id);

    void emitAuditEvent({
      event: "SSO_CONFIG_UPDATED",
      organizationId: updated.organizationId,
      actorId: admin.adminId,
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
      logTag: "[admin/sso/config/:configId][PUT]",
    });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const access = await findConfigOr404(configId);
    if (!access) {
      return NextResponse.json({ error: "SSO config not found." }, { status: 404 });
    }
    const { admin, config: existing } = access;

    await prisma.ssoConfig.delete({ where: { id: configId } });
    await deleteBaProviderMirror(configId);

    void emitAuditEvent({
      event: "SSO_CONFIG_DELETED",
      organizationId: existing.organizationId,
      actorId: admin.adminId,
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
      logTag: "[admin/sso/config/:configId][DELETE]",
    });
  }
}
