import { NextResponse } from "next/server";

import { PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { emitAuditEvent } from "@/lib/audit/log";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { mirrorSsoConfigToBaProvider } from "@/lib/sso/ba-mirror";
import { adminCreateSsoConfigSchema } from "@/lib/sso/config-schema";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const organizationId = url.searchParams.get("organizationId");
    if (!organizationId) {
      return NextResponse.json(
        { error: "organizationId is required." },
        { status: 400 },
      );
    }

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, organizationId);

    const configs = await prisma.ssoConfig.findMany({
      where: { organizationId },
      include: {
        domainLinks: {
          select: { id: true, domain: true, verificationStatus: true },
        },
        certificates: {
          where: { rotatedAt: null },
          select: { id: true, expiresAt: true, isPrimary: true },
          orderBy: { expiresAt: "asc" },
        },
        _count: {
          select: {
            roleMappings: true,
            certificates: { where: { rotatedAt: null } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const safeConfigs = configs.map(({ clientSecret: _secret, ...rest }) => rest);
    return NextResponse.json({ configs: safeConfigs });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load SSO configs.",
      logTag: "[admin/sso/config][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const parsed = adminCreateSsoConfigSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    const { organizationId, ...configData } = parsed.data;
    const admin = await requireAdminPermission(
      PERMISSIONS.SSO_MANAGE,
      organizationId,
    );

    const created = await prisma.ssoConfig.create({
      data: { ...configData, organizationId },
    });

    await mirrorSsoConfigToBaProvider(created.id);

    void emitAuditEvent({
      event: "SSO_CONFIG_CREATED",
      organizationId,
      actorId: admin.adminId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: { provider: created.provider, configId: created.id },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] SSO_CONFIG_CREATED emit failed",
      ),
    );

    const { clientSecret: _secret, ...safeConfig } = created;
    return NextResponse.json({ config: safeConfig });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create SSO config.",
      logTag: "[admin/sso/config][POST]",
    });
  }
}
