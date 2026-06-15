import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth/server";
import type { CVData, PartialCVAnalysisResponse } from "@/types/cv";
import { buildRecommendedCvData } from "@/lib/cv/recommended-data";
import ClientCVBuilderPage from "./ClientCVBuilderPage";

interface CVBuilderPageProps {
  params: Promise<{
    id: string;
  }>;
}

async function getCompletedAnalysis(sessionId: string, userId: string) {
  return prisma.cVAnalysisSession.findFirst({
    where: {
      id: sessionId,
      userId,
      status: "completed",
    },
    include: {
      analysis: true,
    },
  });
}

export default async function CVBuilderPage({ params }: CVBuilderPageProps) {
  const { id } = await params;
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const completedSession = await getCompletedAnalysis(id, session.user.id);
  if (!completedSession) {
    redirect(`/cv/${id}`);
  }

  const analysisData =
    (completedSession.analysis?.analysisData as PartialCVAnalysisResponse | null) ??
    null;
  const cvData: CVData = buildRecommendedCvData(analysisData);

  return (
    <ClientCVBuilderPage
      sessionId={completedSession.id}
      fileName={completedSession.fileName}
      cvData={cvData}
      analysisData={analysisData}
    />
  );
}
