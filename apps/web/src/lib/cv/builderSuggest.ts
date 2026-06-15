import type { PartialCVAnalysisResponse } from "@/types/cv";
import { prisma } from "@/lib/prisma";

export const BUILDER_SUGGEST_MODEL = "gpt-5-nano";

export interface BuilderSuggestionContext {
  targetRole: string | null;
  targetFocus: string | null;
}

export async function getBuilderSuggestionContext(
  sessionId: string,
  userId: string,
): Promise<BuilderSuggestionContext | null> {
  const analysisSession = await prisma.cVAnalysisSession.findFirst({
    where: {
      id: sessionId,
      userId,
      status: "completed",
    },
    include: {
      analysis: true,
    },
  });

  if (!analysisSession?.analysis?.analysisData) {
    return null;
  }

  const analysisData = analysisSession.analysis
    .analysisData as PartialCVAnalysisResponse;
  const metadata = analysisData.analysis?.metadata as
    | {
        target_role?: string | null;
        target_focus?: string | null;
      }
    | undefined;

  return {
    targetRole: metadata?.target_role ?? null,
    targetFocus: metadata?.target_focus ?? null,
  };
}
