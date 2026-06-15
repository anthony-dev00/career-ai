import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import type { ClassWithDetails, CurriculumModelType } from "./types";

export async function getMemberRole(
  userId: string,
  organizationId: string,
): Promise<string> {
  const member = await prisma.organizationMember.findFirst({
    where: {
      organizationId,
      userId,
      status: "ACTIVE",
    },
    select: { role: true },
  });
  return member?.role ?? "STUDENT";
}

/**
 * Shared auth middleware for curriculum routes.
 * Validates user, organization, and role-based permissions.
 */
export async function validateClassAccess(
  userId: string | null | undefined,
  organizationId: string | null | undefined,
  classId?: string,
  requiredRoles?: string[],
): Promise<
  | { authorized: false; response: NextResponse }
  | { authorized: true; role: string }
> {
  if (!userId) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  if (!organizationId) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "No active organization" },
        { status: 400 },
      ),
    };
  }

  const role = await getMemberRole(userId, organizationId);

  if (role === "STUDENT") {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (requiredRoles && !requiredRoles.includes(role)) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { authorized: true, role };
}

/**
 * Format class data for API responses.
 */
export function formatClassData(cls: {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  teacherId: string;
  isActive: boolean;
  startsAt?: Date | null;
  createdAt: Date;
  teacher?: { name: string | null } | null;
  _count?: { enrollments: number } | null;
  enrollments?: unknown[];
  curriculum?: {
    name: string;
    template: { modelType: string };
  } | null;
}): ClassWithDetails {
  return {
    id: cls.id,
    name: cls.name,
    description: cls.description,
    organizationId: cls.organizationId,
    teacherId: cls.teacherId,
    isActive: cls.isActive,
    startsAt: cls.startsAt?.toISOString() ?? null,
    createdAt: cls.createdAt.toISOString(),
    teacherName: cls.teacher?.name ?? "Unknown",
    studentCount: cls._count?.enrollments ?? cls.enrollments?.length ?? 0,
    curriculum: cls.curriculum
      ? {
          templateName: cls.curriculum.name,
          modelType: cls.curriculum.template.modelType as CurriculumModelType,
        }
      : null,
  };
}
