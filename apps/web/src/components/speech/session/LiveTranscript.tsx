"use client";

import { useMemo } from "react";
import { Mic, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { LiveTranscriptProps } from "@/types/coach";

const normalizeText = (value: string | null | undefined) =>
  typeof value === "string" ? value.trim() : "";

export default function DeepgramLiveTranscript({
  isConnected,
  isTranscriptLoading,
  currentTurnOrder,
  turns,
}: LiveTranscriptProps) {
  const orderedTurns = useMemo(
    () =>
      turns
        .slice()
        .sort(
          (a, b) =>
            a.turnOrder - b.turnOrder || a.updatedAt - b.updatedAt,
        ),
    [turns],
  );

  const { finalText, liveText } = useMemo(() => {
    const finalSegments: string[] = [];
    let currentInterim = "";
    let fallbackInterim = "";

    orderedTurns.forEach((turn) => {
      const finalized = normalizeText(turn.finalText);
      if (finalized.length > 0) {
        finalSegments.push(finalized);
        return;
      }

      const interim = normalizeText(turn.interimText);
      if (!interim.length) {
        return;
      }

      if (turn.turnOrder === currentTurnOrder) {
        currentInterim = interim;
      } else if (!fallbackInterim.length) {
        fallbackInterim = interim;
      }
    });

    return {
      finalText: finalSegments.join(" ").trim(),
      liveText: (currentInterim || fallbackInterim).trim(),
    };
  }, [currentTurnOrder, orderedTurns]);

  const hasContent = finalText.length > 0 || liveText.length > 0;

  const shouldRender = isTranscriptLoading || (isConnected && hasContent);

  if (!shouldRender) {
    return null;
  }

  const statusTone = isTranscriptLoading
    ? "text-amber-600 border-amber-200 bg-amber-50"
    : isConnected
      ? "text-emerald-600 border-emerald-200 bg-emerald-50"
      : "text-muted-foreground border-border/50 bg-muted/30";

  return (
    <Card className="border border-border/40 bg-white">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Mic className="h-4 w-4 text-primary" />
            Live Transcript
          </CardTitle>
          <Badge variant="outline" className={`rounded-full text-xs ${statusTone}`}>
            {isTranscriptLoading ? (
              <span className="flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" />
                Processing
              </span>
            ) : (
              <span>{isConnected ? "Listening" : "Idle"}</span>
            )}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isTranscriptLoading && !hasContent ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-5/6" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : (
          <div className="space-y-3 text-[1.05rem] leading-relaxed tracking-wide">
            <div className="rounded-2xl border border-slate-100/60 bg-slate-50/70 px-4 py-3">
              {finalText ? (
                <p className="font-semibold text-slate-900">{finalText}</p>
              ) : null}
              {liveText ? (
                <p className={finalText ? "mt-2 text-slate-500" : "text-slate-500"}>
                  {liveText}
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    Live
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
