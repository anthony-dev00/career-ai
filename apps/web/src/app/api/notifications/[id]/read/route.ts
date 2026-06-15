import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/**
 * Marks the specified notification as read for the authenticated user.
 *
 * @param _ - An unused NextRequest object for the route handler.
 * @param params - A promise resolving to an object with `id` (the notification ID).
 * @returns A JSON HTTP response. On success, `data` contains `id`, `isRead`, and `readAt` (ISO string or `null`). May return a JSON error with status `401` (Unauthorized) or `404` (Not found), or a standardized error response for other failures.
 */
export async function PATCH(_req: NextRequest, { params }: Params) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const row = await prisma.notification.findFirst({
      where: { id, userId },
    });

    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const now = new Date();
    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: now },
    });

    return NextResponse.json({
      data: {
        id: updated.id,
        isRead: updated.isRead,
        readAt: updated.readAt?.toISOString() ?? null,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update notification.",
      logTag: "[notifications/read][PATCH]",
    });
  }
}
