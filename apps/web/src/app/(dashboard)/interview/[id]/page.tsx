import { redirect } from "next/navigation";
import { InterviewStatus } from "@thorneai/db";

import { InterviewSessionClient } from "@/components/interview/InterviewSessionClient";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

export default async function InterviewSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const sParams = await searchParams;
  const presetRole =
    typeof sParams.role === "string" ? sParams.role : undefined;
  const presetCluster =
    typeof sParams.cluster === "string" ? sParams.cluster : undefined;
  const curriculumClassId =
    typeof sParams.curriculumClassId === "string" ? sParams.curriculumClassId : undefined;
  const curriculumLessonId =
    typeof sParams.curriculumLessonId === "string" ? sParams.curriculumLessonId : undefined;
  const returnTo =
    typeof sParams.returnTo === "string" ? sParams.returnTo : undefined;
  const { id: rawId } = await params;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  const record = await prisma.interviewSession.findFirst({
    where: { id, userId: session.user.id },
    include: {
      _count: { select: { transcripts: true, scores: true, webhookEvents: true } },
    },
  });

  if (!record) {
    redirect("/interview/history");
  }

  const isFinished =
    record.status === InterviewStatus.completed ||
    record.status === InterviewStatus.errored ||
    !!record.endedAt;

  if (isFinished) {
    if (
      record.status !== InterviewStatus.completed &&
      record.status !== InterviewStatus.errored &&
      !!record.endedAt
    ) {
      await prisma.interviewSession.update({
        where: { id: record.id },
        data: {
          status: InterviewStatus.completed,
        },
      });
    }
    const resultParams = new URLSearchParams();
    if (curriculumClassId) resultParams.set("curriculumClassId", curriculumClassId);
    if (curriculumLessonId) resultParams.set("curriculumLessonId", curriculumLessonId);
    if (returnTo) resultParams.set("returnTo", returnTo);
    const qs = resultParams.toString();
    redirect(`/interview/${record.id}/results${qs ? `?${qs}` : ""}`);
  }

  return (
    <InterviewSessionClient
      sessionId={id}
      initialJobRole={presetRole}
      initialCluster={presetCluster}
    />
  );
}
