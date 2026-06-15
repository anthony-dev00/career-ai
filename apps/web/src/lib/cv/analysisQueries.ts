import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import type {
  CVAnalysisResponse,
  CVAnalysisSessionWithData,
  ProgressStage,
} from "@/types/cv";

export async function getUserAnalysisSessions(
  userId: string,
  organizationId: string,
): Promise<CVAnalysisSessionWithData[]> {
  try {
    const sessions = await prisma.cVAnalysisSession.findMany({
      where: { userId, organizationId },
      include: {
        analysis: {
          select: {
            overallScore: true,
            progressStage: true,
            progressPercent: true,
            analysisData: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Transform Prisma data to match CVAnalysisSessionWithData type
    return sessions.map((session) => ({
      id: session.id,
      file_name: session.fileName,
      file_size: session.fileSize || 0,
      status: session.status as
        | "error"
        | "processing"
        | "completed"
        | "pending",
      created_at: session.createdAt.toISOString(),
      updated_at: session.updatedAt.toISOString(),
      completed_at: session.completedAt ? session.completedAt.toISOString() : null,
      analysis: session.analysis
        ? {
            created_at: session.analysis.createdAt.toISOString(),
            overall_score: session.analysis.overallScore ?? null,
            updated_at: session.analysis.updatedAt.toISOString(),
            progress_stage:
              (session.analysis.progressStage as ProgressStage) ?? null,
            progress_percent: session.analysis.progressPercent ?? null,
            analysis_data: session.analysis.analysisData
              ? (session.analysis.analysisData as unknown as CVAnalysisResponse)
              : null,
          }
        : null,
    }));
  } catch (error) {
    logger.error({ error: String(error) }, "Error fetching user analysis sessions");
    return [];
  }
}

// Removed legacy JSONB aggregation for analysis overview.

export async function getLatestAnalysisData(userId: string, organizationId: string) {
  try {
    const latestAnalysis = await prisma.cVAnalysisData.findFirst({
      where: {
        session: {
          userId,
          organizationId,
          status: "completed",
        },
      },
      select: {
        analysisData: true,
        overallScore: true,
        session: {
          select: {
            fileName: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return latestAnalysis;
  } catch (error) {
    logger.error({ error: String(error) }, "Error fetching latest analysis data");
    return null;
  }
}
