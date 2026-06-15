import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  canMutateAnnouncement,
  resolveAnnouncementReadAccess,
} from "@/lib/curriculum/announcement-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ classId: string; announcementId: string }>;
};

/**
 * Update an announcement (title, body, pin). Allowed for the class teacher, org admin, or moderator rules in `canMutateAnnouncement`.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();
    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, announcementId } = await params;

    const access = await resolveAnnouncementReadAccess(
      requesterId,
      classId,
      session?.user?.organizationId,
    );
    if (!access.ok) return access.response;

    const existing = await prisma.classAnnouncement.findFirst({
      where: { id: announcementId, classId },
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (
      !canMutateAnnouncement(
        access.actor,
        existing.authorId,
        requesterId,
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await req.json()) as {
      title?: string;
      content?: string;
      isPinned?: boolean;
    };

    const data: {
      title?: string;
      content?: string;
      isPinned?: boolean;
    } = {};

    if (body.title !== undefined) {
      const t = typeof body.title === "string" ? body.title.trim() : "";
      if (!t) {
        return NextResponse.json({ error: "title cannot be empty" }, { status: 400 });
      }
      data.title = t;
    }
    if (body.content !== undefined) {
      const c = typeof body.content === "string" ? body.content.trim() : "";
      if (!c) {
        return NextResponse.json(
          { error: "content cannot be empty" },
          { status: 400 },
        );
      }
      data.content = c;
    }
    if (body.isPinned !== undefined) {
      data.isPinned = Boolean(body.isPinned);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    const row = await prisma.classAnnouncement.update({
      where: { id: announcementId, classId },
      data,
      include: {
        author: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({
      data: {
        id: row.id,
        title: row.title,
        content: row.content,
        isPinned: row.isPinned,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        author: row.author,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update announcement.",
      logTag: "[curriculum/announcements][PATCH]",
    });
  }
}

/**
 * Delete an announcement. Same access rules as PATCH.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const { userId: requesterId, session } = await getUser();
    if (!requesterId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId, announcementId } = await params;

    const access = await resolveAnnouncementReadAccess(
      requesterId,
      classId,
      session?.user?.organizationId,
    );
    if (!access.ok) return access.response;

    const existing = await prisma.classAnnouncement.findFirst({
      where: { id: announcementId, classId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (
      !canMutateAnnouncement(
        access.actor,
        existing.authorId,
        requesterId,
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.classAnnouncement.delete({ where: { id: announcementId, classId } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete announcement.",
      logTag: "[curriculum/announcements][DELETE]",
    });
  }
}
