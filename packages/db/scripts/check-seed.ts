/* eslint-disable @typescript-eslint/no-explicit-any */
import "dotenv/config";
import { prisma } from "../src/client.js";

async function main() {
  const student = await prisma.user.findFirst({
    where: { email: "student1@local.dev" },
    select: { id: true, email: true },
  });
  if (!student) {
    console.log("student1 not found");
    return;
  }

  const sessions = await prisma.interviewSession.findMany({
    where: { userId: student.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { transcripts: true, scores: true } } },
  });
  const speech = await prisma.speechCoachSession.findMany({
    where: { userId: student.id },
    orderBy: { createdAt: "desc" },
    include: { speechCoachAnalysis: { select: { analysisData: true } } },
  });

  console.log(`\n=== ${student.email} ===\n`);
  console.log(`Interview sessions: ${sessions.length}`);
  console.table(
    sessions.map((s) => ({
      role: (s.metadata as any)?.job_role ?? "—",
      cluster: (s.metadata as any)?.cluster ?? "—",
      status: s.status,
      scores: s._count.scores,
      transcripts: s._count.transcripts,
      day: s.createdAt.toISOString().slice(0, 10),
    })),
  );

  console.log(`\nSpeech sessions: ${speech.length}`);
  console.table(
    speech.map((s) => {
      const data = s.speechCoachAnalysis?.analysisData as any;
      const sc = data?.result?.scorecard ?? [];
      return {
        role: s.jobRole ?? "—",
        cluster: s.cluster ?? "—",
        items: sc.length,
        avg:
          sc.length > 0
            ? Math.round(
                sc.reduce((a: number, b: any) => a + b.score, 0) / sc.length,
              )
            : 0,
        wpm: data?.analysisResult?.wpm ?? "—",
        issues: (data?.result?.issues ?? []).length,
        day: s.createdAt.toISOString().slice(0, 10),
      };
    }),
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    return prisma.$disconnect();
  });
