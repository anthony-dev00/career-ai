import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { apiErrorResponse } from "@/lib/server/api-errors";

type RouteContext = { params: Promise<{ configId: string }> };

const createRoleMappingSchema = z.object({
  attribute: z.string().min(1).max(255),
  operator: z.enum(["EQUALS", "CONTAINS", "STARTS_WITH", "REGEX"]),
  value: z.string().min(1).max(255),
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]),
  priority: z.number().int().min(0).max(1000).optional(),
});

async function assertConfigOwnership(configId: string, organizationId: string) {
  const config = await prisma.ssoConfig.findUnique({
    where: { id: configId },
    select: { organizationId: true },
  });
  if (!config) {
    return { ok: false as const, status: 404, error: "SSO config not found." };
  }
  if (config.organizationId !== organizationId) {
    throw new OrgAdminRequiredError();
  }
  return { ok: true as const };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const guard = await assertConfigOwnership(configId, organizationId);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const roleMappings = await prisma.ssoRoleMapping.findMany({
      where: { ssoConfigId: configId },
      orderBy: [{ priority: "desc" }, { id: "asc" }],
    });
    return NextResponse.json({ roleMappings });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load role mappings.",
      logTag: "[organization/sso/config/:configId/role-mappings][GET]",
    });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const guard = await assertConfigOwnership(configId, organizationId);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const raw = await request.json().catch(() => ({}));
    const parsed = createRoleMappingSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload — attribute, operator, value, and role are required." },
        { status: 400 },
      );
    }

    const roleMapping = await prisma.ssoRoleMapping.create({
      data: {
        ssoConfigId: configId,
        ...parsed.data,
        priority: parsed.data.priority ?? 0,
      },
    });

    return NextResponse.json({ roleMapping }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create role mapping.",
      logTag: "[organization/sso/config/:configId/role-mappings][POST]",
    });
  }
}
