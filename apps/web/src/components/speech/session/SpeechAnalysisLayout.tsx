"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Loader2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import { SpeechAnalysisReport } from "@/components/speech/session/results/SpeechAnalysisReport";

import {
  FinalResult,
  AnalysisResult,
  TranscriptWord,
  SpeechAnalysisPayload,
} from "@/types/speech-analysis";
import { isAnalysisComplete } from "@/lib/speech/utils";
import { useSpeechAnalysis } from "@/hooks/useSpeechAnalysis";


interface SpeechAnalysisLayoutProps {
  sessionId: string;
  className?: string;
  onComplete?: (result: FinalResult) => void;
  initialData?: {
    stage: string;
    progress: number;
    result: FinalResult;
    analysisResult: AnalysisResult;
    transcript?: TranscriptWord[];
    message?: string;
  };
}

export function SpeechAnalysisLayout({
  sessionId,
  className,
  onComplete,
  initialData,
}: SpeechAnalysisLayoutProps) {
  const { data, error, connected, retry } = useSpeechAnalysis(sessionId);
  const [savedAnalysisData, setSavedAnalysisData] =
    useState<SpeechAnalysisPayload | null>(null);
  const [isLoadingSavedData, setIsLoadingSavedData] = useState(false);
  const [savedDataError, setSavedDataError] = useState<string | null>(null);

  // SSE snapshots nest progress info under `.progress`; initialData is flat.
  // Normalise both shapes into a single flat view.
  const effectiveData = initialData || data;
  const liveProgress = data?.progress;
  const stage =
    liveProgress?.stage ??
    (typeof effectiveData?.stage === "string" ? effectiveData.stage : undefined);
  const progress =
    liveProgress?.progress ??
    (typeof effectiveData?.progress === "number" ? effectiveData.progress : 0);
  const currentStep =
    liveProgress?.message ??
    (typeof effectiveData?.message === "string"
      ? effectiveData.message
      : "Initializing analysis...");

  // Type guard for AnalysisResult
  const isValidAnalysisResult = (result: unknown): result is AnalysisResult => {
    if (!result || typeof result !== "object") {
      return false;
    }

    return (
      "wpm" in result ||
      "loudness" in result ||
      "opensmile" in result ||
      "fillers_llm" in result
    );
  };

  const analysisResultCandidate = effectiveData?.analysisResult;
  const analysisResult = isValidAnalysisResult(analysisResultCandidate)
    ? analysisResultCandidate
    : isValidAnalysisResult(effectiveData?.result)
    ? (effectiveData?.result as AnalysisResult)
    : undefined;
  const isAnalyzing = connected && stage !== "completed" && stage !== "cancelled";
  const finalResult = isAnalysisComplete(effectiveData)
    ? effectiveData.result
    : undefined;
  const isCompleted = stage === "completed" || effectiveData?.stage === "completed";

  const loadSavedData = useCallback(async () => {
    if (savedAnalysisData) return;
    setIsLoadingSavedData(true);
    setSavedDataError(null);
    try {
      const response = await fetch(`/api/speech/sessions/${sessionId}/results`, {
        credentials: "include",
      });
      if (response.ok) {
        const payload = await response.json();
        setSavedAnalysisData(payload.analysis_data as SpeechAnalysisPayload);
      } else {
        setSavedDataError("Failed to load results");
      }
    } catch (err) {
      setSavedDataError(err instanceof Error ? err.message : "Failed to load results");
    } finally {
      setIsLoadingSavedData(false);
    }
  }, [savedAnalysisData, sessionId]);

  // Handle completion callback and fetch results
  useEffect(() => {
    if (!isCompleted || !finalResult) return;
    void loadSavedData();
    if (onComplete) onComplete(finalResult);
  }, [finalResult, isCompleted, loadSavedData, onComplete]);

  // Error state
  if (error) {
    return (
      <Card className={className}>
        <CardContent className="p-8 text-center">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
          <h3 className="text-lg font-semibold mb-2">Analysis Error</h3>
          <p className="text-muted-foreground mb-4">{error}</p>
          <div className="flex gap-2 justify-center">
            <Button onClick={retry} variant="outline">
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Loading state — gradual-fill processing shell. Title is "Processing data"
  // (matches CV processing). Chips slot in as the ingest pipeline emits them
  // (WPM → loudness → voiced ratio → fillers) instead of waiting for the
  // final report.
  if (isAnalyzing) {
    const wpm = analysisResult?.wpm ?? null;
    const lufs = analysisResult?.loudness?.lufs_integrated ?? null;
    const voiced = analysisResult?.opensmile?.voiced_ratio ?? null;
    const fillers = analysisResult?.fillers_llm?.total_count ?? null;
    const chips: Array<{
      label: string;
      value: string | null;
      unit?: string;
    }> = [
      {
        label: "WPM",
        value: typeof wpm === "number" ? String(Math.round(wpm)) : null,
        unit: "words/min",
      },
      {
        label: "LUFS",
        value: typeof lufs === "number" ? lufs.toFixed(1) : null,
        unit: "loudness",
      },
      {
        label: "Voiced",
        value:
          typeof voiced === "number"
            ? `${Math.round(voiced * 100)}%`
            : null,
        unit: "voiced ratio",
      },
      {
        label: "Fillers",
        value: typeof fillers === "number" ? String(fillers) : null,
        unit: fillers === 1 ? "filler" : "fillers",
      },
    ];
    return (
      <Card className={className}>
        <CardContent className="p-8">
          <div className="text-center mb-6">
            <div className="text-[40px] mb-2" aria-hidden>
              🎙️
            </div>
            <h3 className="text-lg font-semibold mb-1">Processing data</h3>
            <p className="text-muted-foreground">{currentStep}</p>
          </div>

          <div className="space-y-4">
            <Progress value={progress} className="w-full" />
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>{Math.round(progress)}%</span>
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3 animate-spin" aria-hidden />
                Live
              </span>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t">
            <h4 className="font-medium mb-3 text-sm uppercase tracking-wide text-muted-foreground">
              Data coming in
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              {chips.map((c) => {
                const ready = c.value !== null;
                return (
                  <div
                    key={c.label}
                    className={
                      ready
                        ? "p-3 rounded border border-emerald-200 bg-emerald-50"
                        : "p-3 rounded border border-dashed border-neutral-300 bg-neutral-50/60"
                    }
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {c.label}
                    </div>
                    <div className="mt-1 font-bold text-lg tabular-nums">
                      {ready ? c.value : (
                        <span className="inline-block h-5 w-14 animate-pulse rounded bg-neutral-200 align-middle" />
                      )}
                    </div>
                    {c.unit ? (
                      <div className="text-[11px] text-muted-foreground">
                        {c.unit}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Completed state with coaching analysis display
  const composedReportData =
    savedAnalysisData ||
    (finalResult
      ? {
          result: finalResult,
          analysisResult,
          ...(analysisResult || {}),
          ...finalResult,
        }
      : undefined);

  if (isCompleted && composedReportData) {
    return (
      <div className={className}>
        <div className="flex items-center justify-between mb-6">
          <Badge variant="default" className="bg-green-100 text-green-700">
            <CheckCircle className="w-3 h-3 mr-1" />
            Analysis Complete
          </Badge>
        </div>

        {isLoadingSavedData ? (
          <Card>
            <CardContent className="p-8 text-center">
              <Loader2 className="w-8 h-8 mx-auto mb-4 animate-spin text-primary" />
              <p>Loading analysis results...</p>
            </CardContent>
          </Card>
        ) : savedDataError ? (
          <Card>
            <CardContent className="p-8 text-center">
              <AlertCircle className="w-8 h-8 mx-auto mb-4 text-destructive" />
              <p className="text-muted-foreground">{savedDataError}</p>
              <Button variant="outline" className="mt-4" onClick={() => void loadSavedData()}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : (
          <SpeechAnalysisReport
            analysisData={composedReportData}
            className="w-full"
          />
        )}
      </div>
    );
  }

  return null;
}

export default SpeechAnalysisLayout;
