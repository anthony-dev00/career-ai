import { NextResponse } from "next/server";

import { emitAuditEvent } from "@/lib/audit/log";
import { prisma } from "@/lib/prisma";
import { requireOrgAdmin } from "@/lib/auth/require-org-admin";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { mirrorSsoConfigToBaProvider } from "@/lib/sso/ba-mirror";
import { createSsoConfigSchema } from "@/lib/sso/config-schema";

/**
 * Org-admin self-serve SSO config endpoint.
 *
 * Mirrors `/api/admin/sso/config` (workspace-admin) but force-scopes every
 * read/write to `session.organizationId`. Any `organizationId` in the body
 * is IGNORED — the session is the source of truth.
 */

export async function GET() {
  try {
    const { organizationId } = await requireOrgAdmin();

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

    const safeConfigs = configs.map(({ clientSecret: _s, ...rest }) => rest);
    return NextResponse.json({ configs: safeConfigs });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load SSO configs.",
      logTag: "[organization/sso/config][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const { userId: callerUserId, organizationId } = await requireOrgAdmin();

    const parsed = createSsoConfigSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    const created = await prisma.ssoConfig.create({
      data: {
        // Spread body first, then force-scope organizationId last so a
        // rogue Zod-schema field can never override the session org.
        ...parsed.data,
        organizationId,
      },
    });

    // Compute the @better-auth/sso JSON config columns on SsoConfig.
    await mirrorSsoConfigToBaProvider(created.id);

    void emitAuditEvent({
      event: "SSO_CONFIG_CREATED",
      organizationId,
      actorId: callerUserId,
      ipAddress: request.headers.get("x-forwarded-for") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
      metadata: { provider: created.provider, configId: created.id },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] SSO_CONFIG_CREATED emit failed",
      ),
    );

    const { clientSecret: _s, ...safeConfig } = created;
    return NextResponse.json({ config: safeConfig });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create SSO config.",
      logTag: "[organization/sso/config][POST]",
    });
  }
}
