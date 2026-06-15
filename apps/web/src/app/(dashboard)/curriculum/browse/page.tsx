import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { CurriculumBrowseClient } from "@/components/curriculum/CurriculumBrowseClient";
import { getStudentClassPacingSummary } from "@/lib/curriculum/student-class-pacing";
import type {
  MyClassSummary,
  CurriculumTemplateSummary,
} from "@/lib/curriculum/types";

/**
 * Renders the curriculum browse page for the current user, redirecting to the login page if unauthenticated.
 *
 * Builds a list of class summaries ("myClasses") and template previews ("templates") based on the user's organization role:
 * - For students: gathers enrolled classes, computes lesson counts and completion percentages, and augments each class with pacing data (`hasOverdueIncomplete`, `earliestIncompleteDueDate`) when available.
 * - For teachers: lists classes they teach with total lesson counts (progress fields are left null).
 * - For organization admins: lists all organization classes with total lesson counts (progress fields are left null).
 * - When an organization ID is present, lists curriculum templates with unit and class counts for preview.
 *
 * @returns A React element that renders CurriculumBrowseClient populated with the computed `myClasses`, `templates`, and `role`.
 */
export default async function CurriculumBrowsePage() {
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? null;
  const orgId = session?.user?.organizationId ?? null;

  // ---------- My Classes ----------
  // For students: classes they're enrolled in
  // For teachers/admins: classes they teach / all org classes
  let myClasses: MyClassSummary[] = [];

  if (role === "STUDENT") {
    const enrollments = await prisma.classEnrollment.findMany({
      where: { studentId: userId },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            teacher: {
              select: { name: true, email: true },
            },
            curriculum: {
              select: {
                id: true,
                template: {
                  select: { id: true, name: true },
                },
                units: {
                  select: {
                    weeks: {
                      select: {
                        lessons: {
                          select: {
                            id: true,
                            progress: {
                              where: { userId },
                              select: { id: true },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    myClasses = enrollments
      .filter((e) => e.class !== null)
      .map((e) => {
        const cls = e.class!;
        const curriculum = cls.curriculum;

        // Flatten all lessons across units/weeks to compute progress
        const allLessons =
          curriculum?.units.flatMap((u) =>
            u.weeks.flatMap((w) => w.lessons),
          ) ?? [];

        const totalLessons = allLessons.length;
        const completedLessons = allLessons.filter(
          (l) => l.progress.length > 0,
        ).length;
        const progressPercent =
          totalLessons > 0
            ? Math.round((completedLessons / totalLessons) * 100)
            : 0;

        return {
          classId: cls.id,
          className: cls.name,
          teacherName: cls.teacher?.name ?? cls.teacher?.email ?? "Unknown",
          curriculumTitle: curriculum?.template?.name ?? null,
          totalLessons,
          completedLessons,
          progressPercent,
        } satisfies MyClassSummary;
      });

    if (myClasses.length > 0) {
      const summaries = await Promise.all(
        myClasses.map((c) => getStudentClassPacingSummary(c.classId, userId)),
      );
      myClasses = myClasses.map((c, i) => ({
        ...c,
        hasOverdueIncomplete: summaries[i]?.hasOverdueIncomplete,
        earliestIncompleteDueDate:
          summaries[i]?.earliestIncompleteDueDate ?? null,
      }));
    }
  } else if (role === "TEACHER") {
    const classes = await prisma.class.findMany({
      where: { teacherId: userId },
      select: {
        id: true,
        name: true,
        teacher: { select: { name: true, email: true } },
        curriculum: {
          select: {
            template: { select: { id: true, name: true } },
            units: {
              select: {
                weeks: {
                  select: {
                    lessons: {
                      select: { id: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    myClasses = classes.map((cls) => {
      const totalLessons =
        cls.curriculum?.units.flatMap((u) =>
          u.weeks.flatMap((w) => w.lessons),
        ).length ?? 0;

      return {
        classId: cls.id,
        className: cls.name,
        teacherName: cls.teacher?.name ?? cls.teacher?.email ?? "Me",
        curriculumTitle:
          cls.curriculum?.template?.name ?? null,
        totalLessons,
        completedLessons: null, // teachers see aggregate later
        progressPercent: null,
      } satisfies MyClassSummary;
    });
  } else if (role === "ORG_ADMIN" && orgId) {
    const classes = await prisma.class.findMany({
      where: { organizationId: orgId },
      select: {
        id: true,
        name: true,
        teacher: { select: { name: true, email: true } },
        curriculum: {
          select: {
            template: { select: { id: true, name: true } },
            units: {
              select: {
                weeks: {
                  select: {
                    lessons: { select: { id: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    myClasses = classes.map((cls) => {
      const totalLessons =
        cls.curriculum?.units.flatMap((u) =>
          u.weeks.flatMap((w) => w.lessons),
        ).length ?? 0;

      return {
        classId: cls.id,
        className: cls.name,
        teacherName: cls.teacher?.name ?? cls.teacher?.email ?? "—",
        curriculumTitle:
          cls.curriculum?.template?.name ?? null,
        totalLessons,
        completedLessons: null,
        progressPercent: null,
      } satisfies MyClassSummary;
    });
  }

  // ---------- Template Previews ----------
  // Only visible when orgId is set; admins/teachers can act on them
  let templates: CurriculumTemplateSummary[] = [];

  if (orgId) {
    const rawTemplates = await prisma.curriculumTemplate.findMany({
      where: { /* no ownership filtering for now */ },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        units: {
          select: { id: true },
        },
        _count: {
          select: { classCurricula: true },
        },
      },
    });

    templates = rawTemplates.map((t) => ({
      id: t.id,
      title: t.name,
      description: t.description,
      gradeLevel: null,
      subject: null,
      unitCount: t.units.length,
      classCount: t._count.classCurricula,
    }));
  }

  return (
    <CurriculumBrowseClient
      myClasses={myClasses}
      templates={templates}
      role={role}
    />
  );
}
