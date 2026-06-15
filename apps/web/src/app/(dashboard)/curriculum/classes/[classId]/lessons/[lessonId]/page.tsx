import React from "react";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { LessonViewClient } from "@/components/curriculum/editor/LessonViewClient";
import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";
import type { CurriculumLessonDetail } from "@/lib/curriculum/types";

interface PageProps {
  params: Promise<{
    classId: string;
    lessonId: string;
  }>;
  searchParams: Promise<{
    viewAs?: string;
    /** Staff-only: preview IDD / Easy Read lesson chrome on any class */
    easyRead?: string;
  }>;
}

export default async function LessonViewPage({ params, searchParams }: PageProps) {
  const { classId, lessonId } = await params;
  const { viewAs, easyRead } = await searchParams;

  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const [enrollment, cls] = await Promise.all([
    prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: userId } },
      select: { isActive: true },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: { teacherId: true, organizationId: true, name: true },
    }),
  ]);

  const isEnrolledStudent = enrollment?.isActive === true;
  const isTeacher = cls?.teacherId === userId;

  // Org admins can also view and edit lessons
  let isOrgAdmin = false;
  if (!isEnrolledStudent && !isTeacher && cls?.organizationId) {
    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: cls.organizationId,
          userId,
        },
      },
      select: { role: true },
    });
    isOrgAdmin = membership?.role === "ORG_ADMIN";
  }

  if (!isEnrolledStudent && !isTeacher && !isOrgAdmin) redirect("/curriculum");

  const lesson = await prisma.classCurriculumLesson.findFirst({
    where: {
      id: lessonId,
      classWeek: {
        classUnit: {
          classCurriculum: {
            classId,
          },
        },
      },
    },
    select: {
      id: true,
      title: true,
      objective: true,
      order: true,
      toolActivityConfig: true,
      reflectionPrompt: true,
      durationMinutes: true,
      vocabulary: true,
      teksCode: true,
      teksObjective: true,
      classWeekId: true,
      classWeek: {
        select: {
          classUnit: {
            select: {
              name: true,
              classCurriculum: {
                select: {
                  template: { select: { iddMode: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!lesson) notFound();

  let isCompleted = false;
  let isUnlocked = true;

  const canEdit = isTeacher || isOrgAdmin;

  if (!canEdit) {
    const progressRecord = await prisma.studentLessonProgress.findUnique({
      where: { userId_classLessonId: { userId, classLessonId: lesson.id } },
      select: { status: true },
    });
    isCompleted = progressRecord?.status === "COMPLETED";

    if (lesson.order === 1) {
      isUnlocked = true;
    } else {
      const previousLesson = await prisma.classCurriculumLesson.findFirst({
        where: {
          classWeekId: lesson.classWeekId,
          order: lesson.order - 1,
        },
        select: { id: true },
      });

      if (!previousLesson) {
        isUnlocked = true;
      } else {
        const prevProgress = await prisma.studentLessonProgress.findUnique({
          where: {
            userId_classLessonId: {
              userId,
              classLessonId: previousLesson.id,
            },
          },
          select: { status: true },
        });
        isUnlocked = prevProgress?.status === "COMPLETED";
      }
    }
  }

  if (!isUnlocked) redirect(`/curriculum/classes/${classId}`);

  const plateResult = await getLessonPlateForRead({
    lessonId: lesson.id,
    classId,
  });

  const lessonDetail: CurriculumLessonDetail = {
    id: lesson.id,
    title: lesson.title,
    objective: lesson.objective,
    order: lesson.order,
    instructionContent: (plateResult?.plate ?? []) as CurriculumLessonDetail["instructionContent"],
    toolActivityConfig:
      lesson.toolActivityConfig as CurriculumLessonDetail["toolActivityConfig"],
    reflectionPrompt: lesson.reflectionPrompt,
    durationMinutes: lesson.durationMinutes ?? 0,
    vocabulary: lesson.vocabulary,
    teksCode: lesson.teksCode,
    teksObjective: lesson.teksObjective,
    isCompleted,
    isUnlocked,
  };

  const carryForwardLessons =
    !canEdit && lesson.order > 1
      ? (
          await prisma.classCurriculumLesson.findMany({
            where: {
              classWeekId: lesson.classWeekId,
              order: { lt: lesson.order },
            },
            orderBy: { order: "asc" },
            select: { id: true, title: true },
          })
        ).map((item) => ({ lessonId: item.id, title: item.title }))
      : [];

  const weekUrl = `/curriculum/classes/${classId}/weeks/${lesson.classWeekId}`;

  const nextLesson = !canEdit
    ? await prisma.classCurriculumLesson.findFirst({
        where: { classWeekId: lesson.classWeekId, order: lesson.order + 1 },
        select: { id: true },
      })
    : null;

  const nextUrl = nextLesson
    ? `/curriculum/classes/${classId}/lessons/${nextLesson.id}`
    : weekUrl;

  // Staff can use ?viewAs=student to preview the student experience (readonly)
  const viewAsStudent = canEdit && viewAs === "student";

  const curriculumIddMode =
    lesson.classWeek?.classUnit?.classCurriculum?.template?.iddMode === true;
  const easyReadStaffPreview = canEdit && easyRead === "1";
  const easyReadLessonUi = curriculumIddMode || easyReadStaffPreview;

  return (
    <CurriculumInstUIProvider>
      <LessonViewClient
        lesson={lessonDetail}
        classId={classId}
        className={cls?.name ?? ""}
        unitTitle={lesson.classWeek.classUnit.name}
        returnTo={weekUrl}
        nextUrl={nextUrl}
        isTeacher={canEdit}
        viewAsStudent={viewAsStudent}
        carryForwardLessons={carryForwardLessons}
        easyReadLessonUi={easyReadLessonUi}
        readingLevel={easyReadLessonUi ? "EASY" : null}
      />
    </CurriculumInstUIProvider>
  );
}
