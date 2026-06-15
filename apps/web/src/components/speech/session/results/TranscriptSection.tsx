"use client";

import { formatDuration } from "@/lib/speech/utils";
import { Badge } from "@/components/ui/badge";

interface TranscriptSectionProps {
  start: number;
  end?: number;
  label?: string;
  description?: string;
}

export function TranscriptSection({
  start,
  end,
  label,
  description,
}: TranscriptSectionProps) {
  const rangeLabel = end != null ? `${formatDuration(start)} – ${formatDuration(end)}` : formatDuration(start);

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border/40 bg-muted/10 px-4 py-3">
      <Badge variant="outline" className="rounded-full text-xs font-medium">
        {rangeLabel}
      </Badge>
      <div className="space-y-1 text-sm text-muted-foreground">
        {label && <p className="font-medium text-foreground">{label}</p>}
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

export function parseTimeRange(range: string): Array<{ start: number; end?: number }> {
  if (!range) return [];

  return range
    .split(/,|and/gi)
    .map((segment) => segment.trim())
    .map((segment) => {
      const [startRaw, endRaw] = segment.split("-").map((value) => value.trim());
      const start = parseTimestamp(startRaw);
      const end = parseTimestamp(endRaw);
      if (start == null) return null;
      return { start, end: end ?? undefined };
    })
    .filter(Boolean) as Array<{ start: number; end?: number }>;
}

function parseTimestamp(value?: string): number | null {
  if (!value) return null;
  const match = value.match(/(\d+):(\d+)(?::(\d+))?/);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  const millis = match[3] ? Number(match[3]) : 0;
  if (Number.isNaN(minutes) || Number.isNaN(seconds)) return null;
  return minutes * 60 + seconds + millis / 1000;
}
