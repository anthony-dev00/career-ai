import { NextResponse } from "next/server";
import { OrganizationMemberStatus } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

export type TeacherPlanAccessResult =
  | { authorized: false; response: NextResponse }
  | {
      authorized: true;
      cls: {
        id: string;
        isActive: boolean;
        organizationId: string;
        teacherId: string;
      };
      membership: {
        role: string;
        status: OrganizationMemberStatus;
        suspended: boolean;
      };
    };

export async function authorizeTeacherPlanAccess(
  classId: string,
  userId: string,
  organizationId: string | null | undefined,
): Promise<TeacherPlanAccessResult> {
  if (!organizationId) {
    return {
      authorized: false,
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
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      isActive: true,
      organizationId: true,
      teacherId: true,
    },
  });

  if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Not found" }, { status: 404 }),
    };
  }

  if (membership.role === "TEACHER" && cls.teacherId !== userId) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { authorized: true, cls, membership };
}
