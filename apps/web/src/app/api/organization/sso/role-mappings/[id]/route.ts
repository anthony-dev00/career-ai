import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { apiErrorResponse } from "@/lib/server/api-errors";

type RouteContext = { params: Promise<{ id: string }> };

const updateRoleMappingSchema = z.object({
  attribute: z.string().min(1).max(255).optional(),
  operator: z.enum(["EQUALS", "CONTAINS", "STARTS_WITH", "REGEX"]).optional(),
  value: z.string().min(1).max(255).optional(),
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]).optional(),
  priority: z.number().int().min(0).max(1000).optional(),
});

async function resolveOwningOrgId(ruleId: string): Promise<string | null> {
  const rule = await prisma.ssoRoleMapping.findUnique({
    where: { id: ruleId },
    select: { ssoConfig: { select: { organizationId: true } } },
  });
  return rule?.ssoConfig?.organizationId ?? null;
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const ownerOrg = await resolveOwningOrgId(id);
    if (!ownerOrg) {
      return NextResponse.json({ error: "Role mapping not found." }, { status: 404 });
    }
    if (ownerOrg !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    const raw = await request.json().catch(() => ({}));
    const parsed = updateRoleMappingSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload." },
        { status: 400 },
      );
    }

    const roleMapping = await prisma.ssoRoleMapping.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ roleMapping });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update role mapping.",
      logTag: "[organization/sso/role-mappings/:id][PUT]",
    });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const ownerOrg = await resolveOwningOrgId(id);
    if (!ownerOrg) {
      return NextResponse.json({ error: "Role mapping not found." }, { status: 404 });
    }
    if (ownerOrg !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    await prisma.ssoRoleMapping.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete role mapping.",
      logTag: "[organization/sso/role-mappings/:id][DELETE]",
    });
  }
}
