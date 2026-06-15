import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { LessonEditorClient } from "@/components/curriculum/editor/LessonEditorClient";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";

interface PageProps {
  params: Promise<{
    classId: string;
    lessonId: string;
  }>;
}

export default async function LessonEditPage({ params }: PageProps) {
  const { classId, lessonId } = await params;

  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const classRecord = await prisma.class.findUnique({
    where: { id: classId },
    select: { teacherId: true, organizationId: true, name: true },
  });

  if (!classRecord) notFound();

  const isClassTeacher = classRecord.teacherId === userId;
  // Explicit non-null guard — `null === null` would otherwise let any
  // ORG_ADMIN session into orphan classes with no organizationId.
  const isOrgAdmin =
    !!classRecord.organizationId &&
    session?.user?.organizationId === classRecord.organizationId &&
    session?.user?.organizationRole === "ORG_ADMIN";

  if (!isClassTeacher && !isOrgAdmin) {
    redirect("/curriculum/manage");
  }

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
      reflectionPrompt: true,
      vocabulary: true,
      teksCode: true,
      teksObjective: true,
    },
  });

  if (!lesson) notFound();

  const plateResult = await getLessonPlateForRead({
    lessonId: lesson.id,
    classId,
  });

  return (
    <LessonEditorClient
      classId={classId}
      classDisplayName={classRecord.name}
      editScope={isOrgAdmin && !isClassTeacher ? "org" : "class"}
      contentSource={plateResult?.source ?? null}
      upstreamHasChanges={plateResult?.upstreamHasChanges ?? false}
      lesson={{
        ...lesson,
        instructionContent: (plateResult?.plate as unknown[] | null) ?? null,
      }}
      returnPath={`/curriculum/manage/classes/${classId}`}
    />
  );
}
