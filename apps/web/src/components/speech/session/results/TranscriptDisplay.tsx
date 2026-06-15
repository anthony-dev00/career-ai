"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Volume2 } from "lucide-react";
import {
  TranscriptWord,
  FillerOccurrence,
} from "@/types/speech-analysis";
import { formatDuration } from "@/lib/speech/utils";

interface TranscriptDisplayProps {
  transcript?: TranscriptWord[];
  fillerOccurrences?: FillerOccurrence[];
  duration?: number;
  audioUrl?: string;
  className?: string;
}

const buildTranscriptWordKey = (word: TranscriptWord, fallbackIndex: number) => {
  const startKey = Number.isFinite(word.start)
    ? Math.round(word.start * 1000)
    : fallbackIndex;
  const endKey = Number.isFinite(word.end)
    ? Math.round(word.end * 1000)
    : startKey;

  return `${startKey}:${endKey}:${word.word.toLowerCase()}`;
};

const sortTranscriptWords = (a: TranscriptWord, b: TranscriptWord) => {
  if (a.start !== b.start) {
    return a.start - b.start;
  }
  return a.end - b.end;
};

export function TranscriptDisplay({
  transcript = [],
  duration = 0,
  className,
}: TranscriptDisplayProps) {
  const words = useMemo(() => {
    const map = new Map<string, TranscriptWord>();

    transcript.forEach((word, index) => {
      const key = buildTranscriptWordKey(word, index);
      const existing = map.get(key);
      const isFinal = word.is_final !== false;

      if (!existing) {
        if (isFinal) {
          map.set(key, word);
        } else {
          map.set(key, { ...word, is_final: isFinal });
        }
        return;
      }

      const existingIsFinal = existing.is_final !== false;

      if (!existingIsFinal && isFinal) {
        map.set(key, word);
        return;
      }

      if (existingIsFinal === isFinal) {
        map.set(key, word);
      }
    });

    return Array.from(map.values())
      .filter((word) => word.is_final !== false)
      .sort(sortTranscriptWords);
  }, [transcript]);

  if (words.length === 0) {
    return null;
  }

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold">Transcript</CardTitle>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="rounded-full">
              {words.length} words
            </Badge>
            {duration > 0 && (
              <Badge variant="outline" className="rounded-full">
                {formatDuration(duration)}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-80 w-full">
          <div className="flex flex-wrap gap-x-2 gap-y-2 text-sm leading-relaxed">
            {words.map((word, index) => (
              <span
                key={buildTranscriptWordKey(word, index)}
                title={`Confidence ${(word.confidence * 100).toFixed(1)}% • ${formatDuration(
                  word.start
                )}`}
                className={`rounded-md px-1.5 py-0.5 transition-colors ${wordColor(
                  word.confidence
                )}`}
              >
                {word.word}
              </span>
            ))}
          </div>
        </ScrollArea>
        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Volume2 className="h-3.5 w-3.5" />
          Hover a word to see timing and confidence.
        </div>
      </CardContent>
    </Card>
  );
}

function wordColor(confidence: number) {
  if (confidence >= 0.85) return "text-emerald-700 bg-emerald-50";
  if (confidence >= 0.65) return "text-amber-700 bg-amber-50";
  return "text-rose-700 bg-rose-50";
}
