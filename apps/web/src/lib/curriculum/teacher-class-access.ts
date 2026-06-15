import { NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

export type TeacherClassAccessSuccess = {
  organizationId: string;
  classId: string;
};

export type TeacherClassAccessResult =
  | { ok: true; data: TeacherClassAccessSuccess }
  | { ok: false; response: NextResponse };

/**
 * Verify that the caller is authorized to access the specified class as its teacher or as an organization admin.
 *
 * @param userId - The caller's user id; when missing the function yields an Unauthorized response
 * @param organizationId - The active organization id to validate membership against; when missing the function yields a Bad Request response
 * @param classId - The id of the class to check access for
 * @returns `{ ok: true, data: { organizationId, classId } }` when access is granted; otherwise `{ ok: false, response }` where `response` is a `NextResponse` containing the appropriate HTTP error status and JSON body
 */
export async function requireTeacherClassAccess(
  userId: string | null | undefined,
  organizationId: string | null | undefined,
  classId: string,
): Promise<TeacherClassAccessResult> {
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (!organizationId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No active organization" },
        { status: 400 },
      ),
    };
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId,
        userId,
      },
    },
    select: {
      role: true,
      status: true,
      suspended: true,
    },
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

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      organizationId: true,
      teacherId: true,
      isActive: true,
    },
  });

  if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }

  if (membership.role === "TEACHER" && cls.teacherId !== userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { ok: true, data: { organizationId, classId } };
}
