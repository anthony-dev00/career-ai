import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  canManageAnnouncements,
  resolveAnnouncementReadAccess,
} from "@/lib/curriculum/announcement-access";
import { notifyStudentsOfAnnouncement } from "@/lib/notifications/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ classId: string }> };

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

function serializeAnnouncement(row: {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; name: string | null; email: string };
}) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    isPinned: row.isPinned,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    author: {
      id: row.author.id,
      name: row.author.name,
      email: row.author.email,
    },
  };
}

/**
 * List class announcements (newest first; pinned rows first). Readable by enrolled students, the class teacher, or an org admin.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();
    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;
    const access = await resolveAnnouncementReadAccess(
      requesterId,
      classId,
      session?.user?.organizationId,
    );
    if (!access.ok) return access.response;

    const { searchParams } = new URL(req.url);
    const page = Math.max(
      1,
      parseInt(searchParams.get("page") ?? "1", 10) || 1,
    );
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(
        1,
        parseInt(
          searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE),
          10,
        ) || DEFAULT_PAGE_SIZE,
      ),
    );

    const where = { classId };

    const [totalCount, rows] = await Promise.all([
      prisma.classAnnouncement.count({ where }),
      prisma.classAnnouncement.findMany({
        where,
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          author: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    return NextResponse.json(
      {
        data: rows.map(serializeAnnouncement),
        pagination: { page, pageSize, totalCount, totalPages },
      },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load announcements.",
      logTag: "[curriculum/announcements][GET]",
    });
  }
}

/**
 * Create a class announcement; access is restricted to the class teacher or an organization admin.
 *
 * @returns A JSON NextResponse containing `data` with the created announcement (serialized) and HTTP status `201` on success. Returns error responses with status `401` for unauthorized, `403` for forbidden, or `400` for invalid input.
 *
 * @remarks This handler dispatches notifications to students of the class after creating the announcement; the notification call is performed asynchronously and not awaited.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();
    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;
    const access = await resolveAnnouncementReadAccess(
      requesterId,
      classId,
      session?.user?.organizationId,
    );
    if (!access.ok) return access.response;

    if (!canManageAnnouncements(access.actor)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await req.json()) as { title?: string; content?: string };
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";

    if (!title || !content) {
      return NextResponse.json(
        { error: "title and content are required" },
        { status: 400 },
      );
    }

    const row = await prisma.classAnnouncement.create({
      data: {
        classId,
        authorId: requesterId,
        title,
        content,
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });

    const clsName = await prisma.class.findUnique({
      where: { id: classId },
      select: { name: true },
    });

    void notifyStudentsOfAnnouncement({
      classId,
      className: clsName?.name ?? "Class",
      announcementId: row.id,
      title,
    });

    return NextResponse.json(
      { data: serializeAnnouncement(row) },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create announcement.",
      logTag: "[curriculum/announcements][POST]",
    });
  }
}
