import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireOrgAdmin, OrgAdminRequiredError } from "@/lib/auth/require-org-admin";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { removeCertificate } from "@/lib/sso/certificate-ops";

type RouteContext = { params: Promise<{ id: string }> };

async function resolveOwningOrgId(certId: string): Promise<string | null> {
  const cert = await prisma.ssoCertificate.findUnique({
    where: { id: certId },
    select: { ssoConfig: { select: { organizationId: true } } },
  });
  return cert?.ssoConfig?.organizationId ?? null;
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const { organizationId } = await requireOrgAdmin();

    const ownerOrg = await resolveOwningOrgId(id);
    if (!ownerOrg) {
      return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
    }
    if (ownerOrg !== organizationId) {
      throw new OrgAdminRequiredError();
    }

    await removeCertificate(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete certificate.",
      logTag: "[organization/sso/certificates/:id][DELETE]",
    });
  }
}
