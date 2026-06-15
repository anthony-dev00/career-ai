import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { runScheduledNotificationSync } from "@/lib/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Handle GET requests to return the authenticated user's unread notification count.
 *
 * If the query parameter `sync=1` is present, triggers a scheduled notification sync before computing the count.
 *
 * @returns JSON response with `{ data: { count } }` where `count` is the number of unread notifications for the authenticated user. Returns a 401 JSON `{ error: "Unauthorized" }` when no authenticated user is found.
 */
export async function GET(req: NextRequest) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    if (searchParams.get("sync") === "1") {
      try {
        await runScheduledNotificationSync(userId);
      } catch (syncErr) {
        logger.warn(
          { tag: "[notifications/unread-count][sync]", err: syncErr },
          "Scheduled notification sync failed; returning unread count only.",
        );
      }
    }

    const count = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    return NextResponse.json({ data: { count } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load unread count.",
      logTag: "[notifications/unread-count][GET]",
    });
  }
}
