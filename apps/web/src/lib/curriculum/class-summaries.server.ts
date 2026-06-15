import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { formatClassData } from "@/lib/curriculum/helpers";
import type { TeacherClassSummary } from "@/lib/curriculum/types";

/**
 * Fetch the class summary list for a teacher or org admin.
 * Wrapped with React.cache() so a single request that calls this from both
 * the layout and the page only issues one DB query.
 */
export const fetchClassSummaries = cache(async (
  userId: string,
  organizationId: string,
  role: "ORG_ADMIN" | "TEACHER",
): Promise<TeacherClassSummary[]> => {
  const where =
    role === "ORG_ADMIN"
      ? { organizationId, isActive: true }
      : { organizationId, teacherId: userId, isActive: true };

  const classes = await prisma.class.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      teacher: { select: { name: true } },
      curriculum: {
        select: { name: true, template: { select: { modelType: true } } },
      },
      _count: { select: { enrollments: { where: { isActive: true } } } },
    },
  });

  return classes.map((cls) => {
    const formatted = formatClassData(cls);
    return {
      id: formatted.id,
      name: formatted.name,
      studentCount: formatted.studentCount,
      curriculumName: formatted.curriculum?.templateName ?? null,
      teacherName: formatted.teacherName,
    };
  });
});
