import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { runScheduledNotificationSync } from "@/lib/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PAGE = 20;
const MAX_PAGE = 100;

/**
 * Retrieves the authenticated user's notifications and optionally triggers a scheduled sync.
 *
 * Recognized query parameters:
 * - `sync=1`: run a scheduled notification sync before listing
 * - `page`: page number (minimum 1)
 * - `pageSize`: page size (clamped between 1 and 100)
 *
 * @param req - The incoming Next.js request; query parameters `sync`, `page`, and `pageSize` are used.
 * @returns A JSON object containing `data` (array of notifications with `id`, `type`, `title`, `message`, `metadata`, `isRead`, `readAt` as ISO string or `null`, and `createdAt` as ISO string) and `pagination` (`page`, `pageSize`, `totalCount`, `totalPages`).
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
          { tag: "[notifications][GET][sync]", err: syncErr },
          "Scheduled notification sync failed; returning list only.",
        );
      }
    }

    const page = Math.max(
      1,
      parseInt(searchParams.get("page") ?? "1", 10) || 1,
    );
    const pageSize = Math.min(
      MAX_PAGE,
      Math.max(
        1,
        parseInt(
          searchParams.get("pageSize") ?? String(DEFAULT_PAGE),
          10,
        ) || DEFAULT_PAGE,
      ),
    );

    const [totalCount, rows] = await Promise.all([
      prisma.notification.count({ where: { userId } }),
      prisma.notification.findMany({
        where: { userId },
        orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    return NextResponse.json({
      data: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        message: r.message,
        metadata: r.metadata,
        isRead: r.isRead,
        readAt: r.readAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      pagination: { page, pageSize, totalCount, totalPages },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load notifications.",
      logTag: "[notifications][GET]",
    });
  }
}
