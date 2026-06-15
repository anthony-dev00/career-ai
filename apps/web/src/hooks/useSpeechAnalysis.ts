"use client";

import { useEffect, useRef, useState } from "react";
import { subscribeToSpeechAnalysis } from "@/lib/speech/sseManager";

interface SpeechAnalysisSnapshot {
  event_type?: string;
  analysis_ready?: boolean;
  error?: string;
  result?: Record<string, unknown>;
  progress?: {
    stage?: string;
    progress?: number;
    message?: string;
    completed_sections?: string[];
    failed_sections?: string[];
    total_sections?: number;
    completed_count?: number;
  };
  [key: string]: unknown;
}

const FINALIZATION_RECOVERY_ERROR =
  "Speech analysis completed but results were not finalized";
const FINALIZATION_RECOVERY_DELAYS_MS = [0, 150, 500];

async function recoverSavedResults(
  sessionId: string,
  currentData: SpeechAnalysisSnapshot | null,
): Promise<SpeechAnalysisSnapshot | null> {
  for (const delayMs of FINALIZATION_RECOVERY_DELAYS_MS) {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    try {
      const response = await fetch(
        `/api/speech/sessions/${sessionId}/results`,
        { credentials: "include" },
      );
      if (!response.ok) continue;

      const payload = (await response.json()) as {
        analysis_data?: Record<string, unknown>;
        progress_stage?: string;
        progress_percent?: number;
      };
      const analysisData = payload.analysis_data;
      if (!analysisData || typeof analysisData !== "object" || Object.keys(analysisData).length === 0) continue;

      return {
        ...(currentData ?? {}),
        event_type: "final_result",
        stage: "completed",
        message: typeof analysisData.message === "string" ? analysisData.message : "Speech analysis completed",
        progress: { stage: "completed", progress: 100 },
        result:
          analysisData.result && typeof analysisData.result === "object" && !Array.isArray(analysisData.result)
            ? (analysisData.result as Record<string, unknown>)
            : analysisData,
        analysis_ready: true,
        timestamp: new Date().toISOString(),
      };
    } catch {
      continue;
    }
  }
  return null;
}

export function useSpeechAnalysis(sessionId: string, refresh: number = 0) {
  const [data, setData] = useState<SpeechAnalysisSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const dataRef = useRef<SpeechAnalysisSnapshot | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!sessionId) return;

    setConnected(true);
    setError(null);

    const unsubscribe = subscribeToSpeechAnalysis<SpeechAnalysisSnapshot>(
      sessionId,
      (snapshot) => {
        dataRef.current = snapshot;
        setData({ ...snapshot });

        if (snapshot.event_type === "final_result") {
          setConnected(false);
          return;
        }

        if (snapshot.event_type === "error") {
          const message = snapshot.error ?? "Analysis failed";
          if (message === FINALIZATION_RECOVERY_ERROR) {
            void recoverSavedResults(sessionId, dataRef.current)
              .then((recovered) => {
                if (recovered) {
                  dataRef.current = recovered;
                  setData(recovered);
                  setError(null);
                } else {
                  setError(message);
                }
                setConnected(false);
              })
              .catch(() => {
                setError(message);
                setConnected(false);
              });
          } else {
            setError(message);
            setConnected(false);
          }
        }
      },
    );

    return () => {
      unsubscribe();
      setConnected(false);
    };
  }, [sessionId, refresh, retryCount]);

  const retry = () => {
    setError(null);
    setData(null);
    setConnected(false);
    setRetryCount((prev) => prev + 1);
  };

  return { data, error, connected, retry };
}
