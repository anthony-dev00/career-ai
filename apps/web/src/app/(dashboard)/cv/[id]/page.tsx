import { redirect } from "next/navigation";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth/server";
import CVAnalysisViewer from "@/components/cv/session/CVAnalysisViewer";

interface CVSessionPageProps {
  params: Promise<{
    id: string;
  }>;
}

async function getAnalysisStatus(sessionId: string, userId: string) {
  try {
    const session = await prisma.cVAnalysisSession.findFirst({
      where: {
        id: sessionId,
        userId: userId,
      },
      include: {
        analysis: true,
      },
    });

    return session;
  } catch (error) {
    logger.error({ error: String(error) }, "Error fetching analysis status");
    return null;
  }
}

export default async function CVSessionPage({ params }: CVSessionPageProps) {
  const { id } = await params;

  // Get user session
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  // Check analysis status using SSR
  const analysisSession = await getAnalysisStatus(id, session.user.id);

  if (!analysisSession) {
    redirect("/cv?error=session-not-found");
  }

  // If analysis is completed, redirect to results page
  if (analysisSession.status === "completed" && analysisSession.analysis) {
    redirect(`/cv/${id}/results`);
  }

  // If analysis is in progress or pending, show streaming component
  return (
    <CVAnalysisViewer analysisId={id} />
  );
}
