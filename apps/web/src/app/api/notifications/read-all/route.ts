import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Marks all unread notifications for the authenticated user as read.
 *
 * @returns A NextResponse containing `{ data: { updated: number } }` with the count of notifications updated on success; a 401 JSON `{ error: "Unauthorized" }` if the user is not authenticated; or a standardized API error response on failure.
 */
export async function POST() {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const now = new Date();
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: now },
    });

    return NextResponse.json({ data: { updated: result.count } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to mark notifications read.",
      logTag: "[notifications/read-all][POST]",
    });
  }
}
