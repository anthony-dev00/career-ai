"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ArrowUpRight, RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { HistoryEntry, SpeechAnalysisPayload } from "@/types/speech-analysis";
import { formatDuration } from "@/lib/speech/utils";
import {
  prepareAnalysisPayload,
  resolveAverageScore,
} from "@/lib/speech/history-insights";


interface AnalysisHistoryProps {
  history: HistoryEntry[];
  onSelectAnalysis?: (entry: HistoryEntry) => void;
  className?: string;
  showFilters?: boolean;
}

type StatusFilter = "all" | "scored" | "processing" | "not-started";

type DerivedStatus = {
  key: "scored" | "processing" | "not-started";
  label: string;
  pillClass: string;
  accentClass: string;
};

function deriveStatus(entry: HistoryEntry, score: number | null): DerivedStatus {
  if (entry.started === false) {
    return {
      key: "not-started",
      label: "Not started",
      pillClass: "bg-[#F5F5F5] text-[#6A7883]",
      accentClass: "border-l-[#C7CDD1]",
    };
  }
  if (score !== null) {
    return {
      key: "scored",
      label: "Scored",
      pillClass: "bg-[#DCEEE4] text-[#03893D]",
      accentClass: "border-l-[#0E68B3]",
    };
  }
  return {
    key: "processing",
    label: "Processing",
    pillClass: "bg-[#FCE5D9] text-[#CF4A00]",
    accentClass: "border-l-[#F59E0B]",
  };
}

function scoreBarColor(score: number): string {
  if (score >= 70) return "bg-[#03893D]";
  if (score >= 40) return "bg-[#F59E0B]";
  return "bg-[#CF4A00]";
}

export function AnalysisHistory({
  history,
  onSelectAnalysis,
  className,
}: AnalysisHistoryProps) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const analysisPayloadById = useMemo(() => {
    const map: Record<string, SpeechAnalysisPayload> = {};
    history.forEach((entry) => {
      const payload = prepareAnalysisPayload(entry);
      if (payload) map[entry.id] = payload;
    });
    return map;
  }, [history]);

  const sessionLabels = useMemo(() => {
    const sorted = [...history].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    const map = new Map<string, string>();
    sorted.forEach((entry, index) => {
      map.set(entry.id, `Session #${sorted.length - index}`);
    });
    return map;
  }, [history]);

  const filteredHistory = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return history
      .filter((entry) => {
        const score = resolveAverageScore(entry);
        const status = deriveStatus(entry, score).key;
        if (statusFilter !== "all" && status !== statusFilter) return false;
        if (!term) return true;
        const haystacks = [
          entry.filename,
          entry.sessionId,
          entry.jobRole ?? "",
          entry.cluster ?? "",
          analysisPayloadById[entry.id]?.summary ?? "",
        ];
        return haystacks.some((value) => value?.toLowerCase().includes(term));
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
  }, [analysisPayloadById, history, searchTerm, statusFilter]);

  const stats = useMemo(() => {
    if (history.length === 0) {
      return {
        totalSessions: 0,
        averageScore: null as number | null,
        bestScore: null as number | null,
        totalDuration: 0,
        topRole: null as string | null,
      };
    }
    const scores = history
      .map((entry) => resolveAverageScore(entry))
      .filter((value): value is number => typeof value === "number");
    const durations = history
      .map((entry) => entry.duration ?? 0)
      .filter((value) => Number.isFinite(value));
    const totalDuration = durations.reduce((acc, v) => acc + v, 0);

    const roleCounts = new Map<string, number>();
    history.forEach((entry) => {
      const role = entry.jobRole?.trim();
      if (!role) return;
      roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
    });
    const topRole =
      [...roleCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      totalSessions: history.length,
      averageScore: scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null,
      bestScore: scores.length ? Math.max(...scores) : null,
      totalDuration,
      topRole,
    };
  }, [history]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: history.length,
      scored: 0,
      processing: 0,
      "not-started": 0,
    };
    history.forEach((entry) => {
      const status = deriveStatus(entry, resolveAverageScore(entry)).key;
      counts[status] += 1;
    });
    return counts;
  }, [history]);

  const handleOpen = (entry: HistoryEntry) => {
    if (onSelectAnalysis) {
      onSelectAnalysis(entry);
      return;
    }
    router.push(`/speech/${entry.sessionId}/results`);
  };

  const handleRetry = (entry: HistoryEntry) => {
    const params = new URLSearchParams();
    if (entry.cluster) params.set("cluster", entry.cluster);
    if (entry.jobRole) params.set("role", entry.jobRole);
    const qs = params.toString();
    router.push(qs ? `/speech/coach?${qs}` : "/speech/coach");
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total sessions" value={stats.totalSessions.toString()} />
        <StatCard
          label="Average score"
          value={stats.averageScore === null ? "—" : `${stats.averageScore}/100`}
        />
        <StatCard
          label="Best score"
          value={stats.bestScore === null ? "—" : `${stats.bestScore}/100`}
        />
        <StatCard
          label={stats.topRole ? "Most practiced role" : "Time practiced"}
          value={stats.topRole ?? formatDuration(stats.totalDuration)}
          subtle={stats.topRole ? undefined : "across all runs"}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-canvas-lg border border-[#E8EAEC] bg-white p-3 shadow-[0_1px_2px_rgba(15,27,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "all", label: "All" },
              { key: "scored", label: "Scored" },
              { key: "processing", label: "Processing" },
              { key: "not-started", label: "Not started" },
            ] as const
          ).map((option) => {
            const active = statusFilter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setStatusFilter(option.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-bold transition-colors",
                  active
                    ? "border-[#0E68B3] bg-[#E0EBF5] text-[#0E68B3]"
                    : "border-[#E8EAEC] bg-white text-[#6A7883] hover:bg-[#F5F5F5]",
                )}
              >
                {option.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[11px] font-bold tabular-nums",
                    active ? "bg-white/80 text-[#0E68B3]" : "bg-[#F5F5F5] text-[#6A7883]",
                  )}
                >
                  {statusCounts[option.key]}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A7883]"
            aria-hidden
          />
          <Input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search by role, cluster, file, or summary"
            className="pl-9 text-[13px]"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filteredHistory.length === 0 ? (
          <div className="rounded-canvas-lg border border-dashed border-[#E8EAEC] bg-white px-6 py-10 text-center">
            <p className="text-[13px] font-bold uppercase tracking-wider text-[#6A7883]">
              No sessions
            </p>
            <p className="mt-1 text-[13px] text-[#6A7883]">
              {history.length === 0
                ? "Your speech runs will appear here once you start practicing."
                : "Adjust the filter or search to see more sessions."}
            </p>
          </div>
        ) : (
          filteredHistory.map((entry) => {
            const score = resolveAverageScore(entry);
            const payload = analysisPayloadById[entry.id];
            const issueCount =
              payload?.issues?.length || entry.finalResult?.issues?.length || 0;
            const status = deriveStatus(entry, score);
            const sessionLabel =
              sessionLabels.get(entry.id) ?? entry.filename;

            return (
              <article
                key={entry.id}
                className={cn(
                  "rounded-canvas-lg border border-[#E8EAEC] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]",
                  "border-l-[3px]",
                  status.accentClass,
                )}
              >
                <div className="flex flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:gap-5">
                  <div className="flex h-14 w-14 flex-col items-center justify-center rounded-canvas-md bg-[#F5F5F5] font-mono text-[#2B3B45] shrink-0">
                    <span className="text-[18px] font-bold leading-none tabular-nums">
                      {score === null ? "—" : score}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6A7883]">
                      {score === null ? "—" : "/100"}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-bold text-[#2B3B45]">
                        {entry.jobRole || sessionLabel}
                      </p>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider",
                          status.pillClass,
                        )}
                      >
                        {status.label}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6A7883]">
                      {entry.cluster ? <span>{entry.cluster}</span> : null}
                      {entry.cluster ? <Dot /> : null}
                      <span>
                        {formatDistanceToNow(new Date(entry.timestamp), {
                          addSuffix: true,
                        })}
                      </span>
                      {entry.duration && entry.duration > 0 ? (
                        <>
                          <Dot />
                          <span>{formatDuration(entry.duration)}</span>
                        </>
                      ) : null}
                      {issueCount > 0 ? (
                        <>
                          <Dot />
                          <span>{issueCount} coaching {issueCount === 1 ? "fix" : "fixes"}</span>
                        </>
                      ) : null}
                    </div>

                    {score !== null ? (
                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E8EAEC]">
                          <div
                            className={cn("h-full rounded-full", scoreBarColor(score))}
                            style={{ width: `${Math.max(2, Math.min(100, score))}%` }}
                          />
                        </div>
                        <span className="text-[12px] font-bold tabular-nums text-[#2B3B45]">
                          {score}/100
                        </span>
                      </div>
                    ) : (
                      <p className="mt-3 text-[12px] font-bold uppercase tracking-wider text-[#6A7883]">
                        {status.key === "processing" ? "Scoring…" : "Not scored"}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 md:shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-canvas-md border-[#E8EAEC] bg-white text-[13px] font-bold text-[#2B3B45] hover:bg-[#F5F5F5]"
                      onClick={() => handleRetry(entry)}
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Retry
                    </Button>
                    <Button
                      type="button"
                      className={cn(
                        "rounded-canvas-md text-[13px] font-bold",
                        score !== null
                          ? "bg-[#0E68B3] text-white hover:bg-[#0A5A9E]"
                          : "bg-[#F5F5F5] text-[#6A7883] hover:bg-[#E8EAEC]",
                      )}
                      onClick={() => handleOpen(entry)}
                    >
                      Open
                      <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {payload?.summary ? (
                  <div className="border-t border-[#E8EAEC] bg-[#FAFBFD] px-4 py-3 text-[12px] leading-normal text-[#2B3B45]">
                    <span className="font-bold uppercase tracking-wider text-[#6A7883]">
                      Summary ·{" "}
                    </span>
                    {payload.summary}
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}


function StatCard({
  label,
  value,
  subtle,
}: {
  label: string;
  value: string;
  subtle?: string;
}) {
  return (
    <div className="rounded-canvas-lg border border-[#E8EAEC] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,27,42,0.04)]">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A7883]">
        {label}
      </p>
      <p className="mt-1 text-[20px] font-bold leading-none text-[#2B3B45] tracking-tight tabular-nums">
        {value}
      </p>
      {subtle ? (
        <p className="mt-1 text-[12px] text-[#6A7883]">{subtle}</p>
      ) : null}
    </div>
  );
}

function Dot() {
  return <span className="h-1 w-1 rounded-full bg-[#C7CDD1]" aria-hidden />;
}


export function HistoryStats({ history }: { history: HistoryEntry[] }) {
  const stats = useMemo(() => {
    if (history.length === 0) {
      return {
        totalSessions: 0,
        averageScore: 0,
        totalDuration: 0,
        bestScore: 0,
        improvement: 0,
      };
    }
    const validScores = history
      .map((entry) => entry.overallScore)
      .filter((score): score is number => typeof score === "number");
    const averageScore = validScores.length
      ? validScores.reduce((acc, score) => acc + score, 0) / validScores.length
      : 0;
    const durations = history
      .map((entry) => entry.duration)
      .filter((duration): duration is number => typeof duration === "number");
    const totalDuration = durations.reduce((acc, duration) => acc + duration, 0);
    const bestScore = validScores.length ? Math.max(...validScores) : 0;
    let improvement = 0;
    if (validScores.length >= 2) {
      improvement = validScores[0] - validScores[validScores.length - 1];
    }
    return {
      totalSessions: history.length,
      averageScore,
      totalDuration,
      bestScore,
      improvement,
    };
  }, [history]);

  return (
    <Card className="border border-border/40">
      <CardContent className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatBlock
          title="Sessions"
          value={stats.totalSessions.toString()}
          subtitle="Completed analyses"
        />
        <StatBlock
          title="Average score"
          value={`${Math.round(stats.averageScore || 0)}`}
          subtitle="Across recent runs"
        />
        <StatBlock
          title="Best score"
          value={`${Math.round(stats.bestScore || 0)}`}
          subtitle="Peak performance"
        />
        <StatBlock
          title="Time practiced"
          value={formatDuration(stats.totalDuration || 0)}
          subtitle="Total recorded"
        />
      </CardContent>
    </Card>
  );
}

function StatBlock({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-3xl border border-border/40 bg-muted/10 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}
