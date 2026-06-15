import { redirect, notFound } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { StudentProgressClient } from "@/components/curriculum/progress/StudentProgressClient";
import type { StudentProgressMap } from "@/lib/curriculum/types";

interface PageProps {
  params: Promise<{ classId: string }>;
}

export default async function StudentProgressPage({ params }: PageProps) {
  const { classId } = await params;
  const { userId } = await getUser();
  if (!userId) redirect("/login");

  // Verify the student is enrolled in this class
  const enrollment = await prisma.classEnrollment.findFirst({
    where: { classId, studentId: userId },
  });

  if (!enrollment) redirect("/curriculum");

  // Delegate to the API route so progress logic stays in one place
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const res = await fetch(
    `${baseUrl}/api/curriculum/classes/${classId}/progress`,
    { cache: "no-store" },
  );

  if (res.status === 404) notFound();
  if (!res.ok) redirect("/curriculum");

  const progress: StudentProgressMap = await res.json();

  return <StudentProgressClient progress={progress} classId={classId} />;
}
