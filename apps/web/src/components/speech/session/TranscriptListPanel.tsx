"use client";

import { useEffect, useMemo, useRef } from "react";
import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { WordWithTimestamp } from "@/types/coach";

interface TranscriptListPanelProps {
  isConnected: boolean;
  isTranscriptLoading: boolean;
  finalWords: WordWithTimestamp[];
  interimWords: WordWithTimestamp[];
  className?: string;
}

function buildWordKey(word: WordWithTimestamp) {
  const start = Number.isFinite(word.startTime)
    ? Math.round(word.startTime * 1000)
    : 0;
  const end = Number.isFinite(word.endTime)
    ? Math.round(word.endTime * 1000)
    : start;
  return `${start}:${end}:${word.text.toLowerCase()}`;
}

function formatTimestamp(seconds?: number) {
  if (!Number.isFinite(seconds)) {
    return "--";
  }
  return `${Number(seconds).toFixed(2)}s`;
}

function confidenceTextTone(confidence?: number) {
  if (typeof confidence !== "number") {
    return "text-slate-700";
  }
  if (confidence >= 0.9) {
    return "text-emerald-700";
  }
  if (confidence >= 0.75) {
    return "text-lime-700";
  }
  if (confidence >= 0.6) {
    return "text-amber-700";
  }
  return "text-rose-700";
}

export default function TranscriptListPanel({
  isConnected,
  isTranscriptLoading,
  finalWords,
  interimWords,
  className,
}: TranscriptListPanelProps) {
  const orderedFinalWords = useMemo(() => {
    const deduped = new Map<string, WordWithTimestamp>();
    finalWords
      .filter((word) => Boolean(word?.text))
      .forEach((word) => deduped.set(buildWordKey(word), word));
    return Array.from(deduped.values()).sort(
      (a, b) => a.startTime - b.startTime || a.endTime - b.endTime,
    );
  }, [finalWords]);

  const orderedInterimWords = useMemo(() => {
    const finalKeys = new Set(orderedFinalWords.map(buildWordKey));
    const deduped = new Map<string, WordWithTimestamp>();

    interimWords
      .filter((word) => Boolean(word?.text))
      .forEach((word) => {
        const key = buildWordKey(word);
        if (!finalKeys.has(key)) {
          deduped.set(key, word);
        }
      });

    return Array.from(deduped.values()).sort(
      (a, b) => a.startTime - b.startTime || a.endTime - b.endTime,
    );
  }, [interimWords, orderedFinalWords]);

  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
  }, [orderedFinalWords, orderedInterimWords, isTranscriptLoading]);

  const statusTone = isTranscriptLoading
    ? "border-amber-200 bg-amber-50 text-amber-700"
    : isConnected
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-slate-200 bg-slate-100 text-slate-600";

  const statusLabel = isTranscriptLoading
    ? "Processing"
    : isConnected
      ? "Listening"
      : "Idle";

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <p className="text-sm font-semibold text-slate-900">Live Transcript</p>
        <Badge variant="outline" className={cn("rounded-full text-xs", statusTone)}>
          {isTranscriptLoading ? (
            <span className="inline-flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              {statusLabel}
            </span>
          ) : (
            statusLabel
          )}
        </Badge>
      </div>

      <div ref={viewportRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {orderedFinalWords.length === 0 && orderedInterimWords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
            {isTranscriptLoading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                Listening for your first phrase...
              </span>
            ) : (
              "Start recording and speak naturally. Your live transcript will appear here."
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-x-1 gap-y-1 text-2xl leading-relaxed tracking-wide">
              {orderedFinalWords.map((word, index) => (
                <span
                  key={`final-${buildWordKey(word)}-${index}`}
                  title={`Final · ${formatTimestamp(word.startTime)} - ${formatTimestamp(
                    word.endTime,
                  )} · Confidence ${
                    typeof word.confidence === "number"
                      ? `${Math.round(word.confidence * 100)}%`
                      : "n/a"
                  }`}
                  className={cn("font-semibold", confidenceTextTone(word.confidence))}
                >
                  {word.punctuated_word || word.text}
                </span>
              ))}
              {orderedInterimWords.map((word, index) => (
                <span
                  key={`interim-${buildWordKey(word)}-${index}`}
                  title={`Interim · ${formatTimestamp(word.startTime)} - ${formatTimestamp(
                    word.endTime,
                  )}`}
                  className="font-medium text-slate-500"
                >
                  {word.punctuated_word || word.text}
                </span>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              {orderedFinalWords.length} final words
              {orderedInterimWords.length > 0
                ? ` · ${orderedInterimWords.length} interim words`
                : ""}{" "}
              • Hover words to inspect confidence and start/end timestamps.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
