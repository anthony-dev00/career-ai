import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { TestClient } from "@/components/curriculum/test/TestClient";
import type { TestDetail } from "@/lib/curriculum/types";
import { normalizeStudentOptions } from "@/lib/curriculum/normalize-options";
import { isStudentClassTestUnlocked } from "@/lib/curriculum/unlock";

interface PageProps {
  params: Promise<{
    classId: string;
    testId: string;
  }>;
  searchParams: Promise<{
    viewAs?: string;
  }>;
}

export default async function TestPage({ params, searchParams }: PageProps) {
  const { classId, testId } = await params;
  const { viewAs } = await searchParams;

  const user = await getUser();
  if (!user?.userId) redirect("/login");

  // ── Determine access: enrolled student OR org staff ──────────────────────

  const [enrollment, cls] = await Promise.all([
    prisma.classEnrollment.findUnique({
      where: { classId_studentId: { classId, studentId: user.userId } },
      select: { isActive: true },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true },
    }),
  ]);

  let isStaff = false;
  if (!enrollment?.isActive) {
    if (!cls) redirect("/curriculum");

    const membership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: cls.organizationId,
          userId: user.userId,
        },
      },
      select: { role: true },
    });

    if (!membership || membership.role === "STUDENT") {
      redirect("/curriculum");
    }
    isStaff = true;
  }

  // ── Fetch test ───────────────────────────────────────────────────────────

  const classTest = await prisma.classCurriculumTest.findFirst({
    where: {
      id: testId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    include: {
      questions: { orderBy: { order: "asc" } },
      classWeek: {
        select: {
          id: true,
          title: true,
          classUnit: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!classTest) notFound();

  // Students must pass the unlock gate; staff bypass it.
  if (!isStaff) {
    const unlocked = await isStudentClassTestUnlocked(
      user.userId,
      classId,
      testId,
    );
    if (unlocked === false || unlocked === null) {
      redirect(`/curriculum/classes/${classId}/weeks/${classTest.classWeekId}`);
    }
  }

  // Staff: only the `viewAs=student` preview mode opens the test screens.
  // A non-preview staff visit lands on the week page so they can use the
  // proper builder/preview affordances there.
  if (isStaff && viewAs !== "student") {
    redirect(`/curriculum/classes/${classId}/weeks/${classTest.classWeekId}`);
  }

  // Only fetch submission history for the actual student.
  const submissions = isStaff
    ? []
    : await prisma.studentTestSubmission.findMany({
        where: { userId: user.userId, classTestId: testId },
        orderBy: { attemptNumber: "desc" },
        select: {
          score: true,
          passed: true,
          attemptNumber: true,
          submittedAt: true,
        },
      });

  const attemptsTaken = submissions.length;
  const bestScore =
    attemptsTaken > 0
      ? submissions.reduce((best, s) => (s.score > best ? s.score : best), submissions[0].score)
      : null;
  const hasPassed = submissions.some((s) => s.passed);

  const test: TestDetail = {
    id: classTest.id,
    title: classTest.title,
    questionCount: classTest.questionCount,
    passingScore: classTest.passingScore,
    maxAttempts: classTest.maxAttempts,
    questions: classTest.questions.map((question) => ({
      id: question.id,
      questionText: question.questionText,
      order: question.order,
      teksCode: question.teksCode ?? null,
      options: normalizeStudentOptions(question.options, question.id),
    })),
    attemptsTaken,
    bestScore,
    hasPassed,
  };

  return (
    <TestClient
      classId={classId}
      test={test}
      unitId={classTest.classWeek.classUnit.id}
      unitTitle={classTest.classWeek.classUnit.name}
      weekId={classTest.classWeek.id}
      weekTitle={classTest.classWeek.title}
      readonly={isStaff}
      attempts={submissions.map((s) => ({
        attemptNumber: s.attemptNumber,
        score: s.score,
        passed: s.passed,
        submittedAt: s.submittedAt.toISOString(),
      }))}
    />
  );
}
