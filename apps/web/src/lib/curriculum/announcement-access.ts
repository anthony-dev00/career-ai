import { NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

export type AnnouncementActor = {
  cls: { id: string; organizationId: string; teacherId: string };
  isClassTeacher: boolean;
  isOrgAdmin: boolean;
  isEnrolledStudent: boolean;
};

/**
 * Resolve whether the requester may read class announcements (enrolled student, class teacher, or org admin).
 *
 * @param requesterId - Authenticated user id
 * @param classId - Class id
 * @param organizationId - Active organization id from session, if any
 * @returns `ok: true` with actor flags, or `ok: false` with an HTTP error response
 */
export async function resolveAnnouncementReadAccess(
  requesterId: string,
  classId: string,
  organizationId: string | null | undefined,
): Promise<
  { ok: true; actor: AnnouncementActor } | { ok: false; response: NextResponse }
> {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      organizationId: true,
      teacherId: true,
      isActive: true,
    },
  });

  if (!cls?.isActive) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }

  if (cls.teacherId === requesterId) {
    return {
      ok: true,
      actor: {
        cls,
        isClassTeacher: true,
        isOrgAdmin: false,
        isEnrolledStudent: false,
      },
    };
  }

  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: requesterId } },
    select: { isActive: true },
  });

  if (enrollment?.isActive) {
    return {
      ok: true,
      actor: {
        cls,
        isClassTeacher: false,
        isOrgAdmin: false,
        isEnrolledStudent: true,
      },
    };
  }

  if (!organizationId || organizationId !== cls.organizationId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: { organizationId, userId: requesterId },
    },
    select: { role: true, status: true, suspended: true },
  });

  if (
    !membership ||
    membership.status !== OrganizationMemberStatus.ACTIVE ||
    membership.suspended ||
    membership.role === "STUDENT"
  ) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (membership.role === "ORG_ADMIN") {
    return {
      ok: true,
      actor: {
        cls,
        isClassTeacher: false,
        isOrgAdmin: true,
        isEnrolledStudent: false,
      },
    };
  }

  return {
    ok: false,
    response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
  };
}

/**
 * Whether the requester may create, update, or delete announcements for the class.
 */
export function canManageAnnouncements(actor: AnnouncementActor): boolean {
  return actor.isClassTeacher || actor.isOrgAdmin;
}

/**
 * Whether the requester may edit or delete an announcement (class teacher or org admin for this class).
 */
export function canMutateAnnouncement(
  actor: AnnouncementActor,
  _authorId: string,
  _requesterId: string,
): boolean {
  return canManageAnnouncements(actor);
}
