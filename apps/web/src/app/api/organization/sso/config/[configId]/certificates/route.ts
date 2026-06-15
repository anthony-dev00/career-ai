import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  getActiveCertificates,
  uploadCertificate,
} from "@/lib/sso/certificate-ops";

type RouteContext = { params: Promise<{ configId: string }> };

const uploadSchema = z.object({
  certificate: z.string().min(1),
  isPrimary: z.boolean().optional(),
});

async function assertConfigOwnership(
  configId: string,
  organizationId: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const config = await prisma.ssoConfig.findUnique({
    where: { id: configId },
    select: { organizationId: true },
  });
  if (!config) {
    return { ok: false, status: 404, error: "SSO config not found." };
  }
  if (config.organizationId !== organizationId) {
    throw new OrgAdminRequiredError();
  }
  return { ok: true };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { configId } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const guard = await assertConfigOwnership(configId, organizationId);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error }, { status: guard.status });
    }

    const certs = await getActiveCertificates(configId);
    return NextResponse.json({ certificates: certs });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load certificates.",
      logTag: "[organization/sso/config/:configId/certificates][GET]",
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

    const parsed = uploadSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    const result = await uploadCertificate(
      configId,
      parsed.data.certificate,
      parsed.data.isPrimary ?? true,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to upload certificate.",
      logTag: "[organization/sso/config/:configId/certificates][POST]",
    });
  }
}
