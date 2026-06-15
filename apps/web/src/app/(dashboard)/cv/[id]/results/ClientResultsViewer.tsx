"use client";

import CVScoutReport from "@/components/cv/session/results/CVScoutReport";
import type { MomentumStats } from "@/lib/insights/speech";
import {
  type AnalysisStatus,
  type PartialCVAnalysisResponse,
} from "@/types/cv";

interface ClientResultsViewerProps {
  analysisData: PartialCVAnalysisResponse;
  sessionId: string;
  overallScore: number | null;
  siblingDelta: number | null;
  isFirstRun: boolean;
  momentum?: MomentumStats;
  isPersonalBest?: boolean;
  sessionInfo: {
    fileName: string;
    fileSize?: number | null;
    userId?: string;
    createdAt: string;
    updatedAt?: string;
    completedAt?: string;
    status: AnalysisStatus;
  };
  /** @deprecated tabs are gone; retained for caller compat. */
  tab?: string;
  returnTo?: string | null;
  curriculumClassId?: string | null;
  curriculumLessonId?: string | null;
}

export default function ClientResultsViewer(props: ClientResultsViewerProps) {
  // Thin wrapper — the real layout lives in CVScoutReport.
  return <CVScoutReport {...props} />;
}
