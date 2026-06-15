import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { proxyToAuth } from "@/lib/admin/sso/auth-proxy";
import { apiErrorResponse } from "@/lib/server/api-errors";

const breakGlassSchema = z.object({
  organizationId: z.string().min(1),
  reason: z.string().max(500).optional(),
  durationHours: z.number().int().min(1).max(72).optional(),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => ({}));
    const parsed = breakGlassSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Validation failed." },
        { status: 400 },
      );
    }

    const { organizationId } = parsed.data;

    await requireAdminPermission(PERMISSIONS.SSO_MANAGE, organizationId);

    const upstream = await proxyToAuth("/internal/admin/break-glass", {
      method: "POST",
      body: parsed.data,
    });

    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to activate break-glass access.",
      logTag: "[admin/sso/break-glass][POST]",
    });
  }
}
