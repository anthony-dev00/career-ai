import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { UnitManageClient } from "@/components/curriculum/manage/UnitManageClient";

interface PageProps {
  params: Promise<{ classId: string; unitId: string }>;
}

export default async function ManageUnitPage({ params }: PageProps) {
  const { classId, unitId } = await params;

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

  const unit = await prisma.classCurriculumUnit.findFirst({
    where: {
      id: unitId,
      classCurriculum: { classId },
    },
    select: {
      name: true,
      weeks: {
        orderBy: { order: "asc" },
        select: {
          title: true,
          lessons: {
            orderBy: { order: "asc" },
            select: { id: true, title: true },
          },
        },
      },
    },
  });

  if (!unit) notFound();

  const lessons = unit.weeks.flatMap((w) =>
    w.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      weekTitle: w.title,
    })),
  );

  return (
    <UnitManageClient
      classId={classId}
      className={classRecord.name}
      unitId={unitId}
      unitName={unit.name}
      lessons={lessons}
    />
  );
}
