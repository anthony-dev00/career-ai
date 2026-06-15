"use client";

/**
 * In-flight CV analysis viewer. Subscribes to Inngest Realtime via
 * `useCVAnalysis`, renders the gradual-fill processing shell while results
 * stream in, then redirects to `/cv/{id}/results` (the scout report) on
 * `final_result`.
 *
 * The pre-redirect screen is the only thing this component renders. Anything
 * after "completed" lives in the scout-report module.
 */

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CVProcessingShell } from "@/components/cv/session/CVProcessingShell";
import { useCVAnalysis } from "@/hooks/useCVAnalysis";
import type { PartialCVAnalysisResponse } from "@/types/cv";

interface CVAnalysisViewerProps {
  analysisId: string;
}

export default function CVAnalysisViewer({ analysisId }: CVAnalysisViewerProps) {
  const router = useRouter();
  const { data: liveData, error } = useCVAnalysis(analysisId);
  const hasRedirected = useRef(false);
  const streamState = liveData as
    | (PartialCVAnalysisResponse & {
        event_type?: string;
        analysis_ready?: boolean;
      })
    | null
    | undefined;

  const eventType = streamState?.event_type;
  const isResultReady =
    streamState?.analysis_ready === undefined
      ? true
      : Boolean(streamState.analysis_ready);

  const shouldNavigateToResults =
    eventType === "final_result" && isResultReady && !hasRedirected.current;

  useEffect(() => {
    if (!shouldNavigateToResults) return;
    hasRedirected.current = true;
    router.replace(`/cv/${analysisId}/results`);
  }, [analysisId, shouldNavigateToResults, router]);

  if (error) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-12 text-center">
        <h2 className="text-[20px] font-semibold text-[#2D3B45]">
          Analysis error
        </h2>
        <p className="text-[14px] text-[#6B7280]">{error}</p>
        <div className="flex justify-center gap-2">
          <Button variant="outline" onClick={() => router.refresh()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Try again
          </Button>
          <Button variant="ghost" onClick={() => router.push("/cv/new")}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Go back
          </Button>
        </div>
      </div>
    );
  }

  // Streaming path — gradual-fill shell. The SSE manager's `progress`
  // field is typed as nullable in the zod schema; the shell tolerates
  // either shape at runtime.
  return (
    <CVProcessingShell
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data={(liveData ?? {}) as any}
    />
  );
}
