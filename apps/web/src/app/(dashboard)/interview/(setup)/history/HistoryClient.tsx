"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Headset,
  PlayCircle,
  RefreshCcw,
  RotateCcw,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/interview/StartTutorialButton";


export type HistoryRowData = {
  id: string;
  rowNum: number;
  clusterRoleLabel: string;
  cluster: string;
  role: string | null;
  duration: string;
  timestamp: string;
  createdDistance: string;
  roundedScore: number | null;
  scorePillColor: "success" | "warning" | "danger" | null;
  statusLabel: string;
  statusVariant: "complete" | "failed" | "progress";
  transcriptCount: number;
  canViewDetails: boolean;
};

type StatusFilter = "all" | "complete" | "failed" | "progress";

function statusAccent(variant: HistoryRowData["statusVariant"]): string {
  if (variant === "complete") return "border-l-[#0E68B3]";
  if (variant === "failed") return "border-l-[#E0061F]";
  return "border-l-[#F59E0B]";
}

function statusPill(variant: HistoryRowData["statusVariant"]): string {
  if (variant === "complete") return "bg-[#DCEEE4] text-[#03893D]";
  if (variant === "failed") return "bg-[#FCE4E5] text-[#E0061F]";
  return "bg-[#FCE5D9] text-[#CF4A00]";
}

function scoreBarColor(score: number): string {
  if (score >= 70) return "bg-[#03893D]";
  if (score >= 40) return "bg-[#F59E0B]";
  return "bg-[#CF4A00]";
}

export function HistoryClient({
  rows,
  totalRuns,
  completedRuns,
}: {
  rows: HistoryRowData[];
  totalRuns: number;
  completedRuns: number;
}) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const stats = useMemo(() => {
    const scores = rows
      .map((row) => row.roundedScore)
      .filter((value): value is number => typeof value === "number");
    const roleCounts = new Map<string, number>();
    rows.forEach((row) => {
      const key = row.role?.trim() || row.cluster.trim();
      if (!key) return;
      roleCounts.set(key, (roleCounts.get(key) ?? 0) + 1);
    });
    const topRole =
      [...roleCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      totalSessions: totalRuns,
      averageScore: scores.length
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null,
      bestScore: scores.length ? Math.max(...scores) : null,
      topRole,
      completedRuns,
    };
  }, [rows, totalRuns, completedRuns]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: rows.length,
      complete: 0,
      failed: 0,
      progress: 0,
    };
    rows.forEach((row) => {
      counts[row.statusVariant] += 1;
    });
    return counts;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (statusFilter !== "all" && row.statusVariant !== statusFilter)
          return false;
        if (!term) return true;
        const haystacks = [row.cluster, row.role ?? "", row.clusterRoleLabel];
        return haystacks.some((value) => value.toLowerCase().includes(term));
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
  }, [rows, searchTerm, statusFilter]);

  const handleOpen = (id: string) => {
    router.push(`/interview/${id}/results`);
  };
  const handleSessionAction = (row: HistoryRowData) => {
    if (row.statusVariant === "progress") {
      router.push(`/interview/${row.id}`);
      return;
    }

    const params = new URLSearchParams();
    if (row.cluster) params.set("cluster", row.cluster);
    if (row.role) params.set("role", row.role);
    const qs = params.toString();
    router.push(qs ? `/interview/new?${qs}` : "/interview/new");
  };

  return (
    <div className="flex flex-col gap-6" data-tour="interview-history">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <StartTutorialButton moduleId="interview" />
        <Button
          asChild
          variant="outline"
          className="rounded-lg border-blue-200 bg-blue-100 text-slate-900"
        >
          <Link href="/interview/history">
            <RefreshCcw className="mr-2 h-4 w-4" />
            Refresh
          </Link>
        </Button>
        <Button
          asChild
          className="rounded-lg bg-linear-to-t from-blue-900 to-blue-700 text-white"
        >
          <Link href="/interview/new">
            <Headset className="mr-2 h-4 w-4" />
            Start new interview
          </Link>
        </Button>
      </div>

      {totalRuns === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E0EBF5]">
              <Headset className="h-7 w-7 text-[#2B7ABC]" aria-hidden />
            </div>
            <div>
              <p className="text-[20px] font-bold tracking-tight text-slate-900">
                No interview sessions yet
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Start your first AI interview to see your history here.
              </p>
            </div>
            <Button
              asChild
              className="rounded-lg bg-linear-to-t from-blue-900 to-blue-700 text-white"
            >
              <Link href="/interview/new">Start new interview</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total sessions"
              value={stats.totalSessions.toString()}
            />
            <StatCard
              label="Average score"
              value={
                stats.averageScore === null ? "—" : `${stats.averageScore}/100`
              }
            />
            <StatCard
              label="Best score"
              value={
                stats.bestScore === null ? "—" : `${stats.bestScore}/100`
              }
            />
            <StatCard
              label={stats.topRole ? "Most practiced role" : "Completed"}
              value={
                stats.topRole
                  ? stats.topRole
                  : `${stats.completedRuns}/${stats.totalSessions}`
              }
              subtle={stats.topRole ? undefined : "scored sessions"}
            />
          </div>

          <div className="flex flex-col gap-3 rounded-canvas-lg border border-[#E8EAEC] bg-white p-3 shadow-[0_1px_2px_rgba(15,27,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "complete", label: "Completed" },
                  { key: "failed", label: "Failed" },
                  { key: "progress", label: "In progress" },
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
                        active
                          ? "bg-white/80 text-[#0E68B3]"
                          : "bg-[#F5F5F5] text-[#6A7883]",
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
                placeholder="Search by role or cluster"
                className="pl-9 text-[13px]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredRows.length === 0 ? (
              <div className="rounded-canvas-lg border border-dashed border-[#E8EAEC] bg-white px-6 py-10 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A7883]">
                  No sessions
                </p>
                <p className="mt-1 text-[13px] text-[#6A7883]">
                  Adjust the filter or search to see more sessions.
                </p>
              </div>
            ) : (
              filteredRows.map((row) => (
                <article
                  key={row.id}
                  className={cn(
                    "rounded-canvas-lg border border-[#E8EAEC] bg-white shadow-[0_1px_2px_rgba(15,27,42,0.04)]",
                    "border-l-[3px]",
                    statusAccent(row.statusVariant),
                  )}
                >
                  <div className="flex flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:gap-5">
                    <div className="flex h-14 w-14 flex-col items-center justify-center rounded-canvas-md bg-[#F5F5F5] font-mono text-[#2B3B45] shrink-0">
                      <span className="text-[18px] font-bold leading-none tabular-nums">
                        {row.roundedScore === null ? "—" : row.roundedScore}
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6A7883]">
                        {row.roundedScore === null ? "—" : "/100"}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[14px] font-bold text-[#2B3B45]">
                          {row.role ?? row.cluster}
                        </p>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider",
                            statusPill(row.statusVariant),
                          )}
                        >
                          {row.statusLabel}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6A7883]">
                        {row.role ? <span>{row.cluster}</span> : null}
                        {row.role ? <Dot /> : null}
                        <span>{row.createdDistance}</span>
                        {row.duration !== "—" ? (
                          <>
                            <Dot />
                            <span>{row.duration}</span>
                          </>
                        ) : null}
                        {row.transcriptCount > 0 ? (
                          <>
                            <Dot />
                            <span>
                              {row.transcriptCount} transcript{" "}
                              {row.transcriptCount === 1 ? "turn" : "turns"}
                            </span>
                          </>
                        ) : null}
                      </div>

                      {row.roundedScore !== null ? (
                        <div className="mt-3 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E8EAEC]">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                scoreBarColor(row.roundedScore),
                              )}
                              style={{
                                width: `${Math.max(2, Math.min(100, row.roundedScore))}%`,
                              }}
                            />
                          </div>
                          <span className="text-[12px] font-bold tabular-nums text-[#2B3B45]">
                            {row.roundedScore}/100
                          </span>
                        </div>
                      ) : (
                        <p className="mt-3 text-[12px] font-bold uppercase tracking-wider text-[#6A7883]">
                          {row.statusVariant === "progress"
                            ? "In progress…"
                            : "No score"}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 md:shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-canvas-md border-[#E8EAEC] bg-white text-[13px] font-bold text-[#2B3B45] hover:bg-[#F5F5F5]"
                        onClick={() => handleSessionAction(row)}
                      >
                        {row.statusVariant === "progress" ? (
                          <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {row.statusVariant === "progress" ? "Continue" : "Retry"}
                      </Button>
                      <Button
                        type="button"
                        disabled={!row.canViewDetails}
                        className={cn(
                          "rounded-canvas-md text-[13px] font-bold",
                          row.canViewDetails
                            ? "bg-[#0E68B3] text-white hover:bg-[#0A5A9E]"
                            : "bg-[#F5F5F5] text-[#6A7883] cursor-not-allowed",
                        )}
                        onClick={() =>
                          row.canViewDetails ? handleOpen(row.id) : undefined
                        }
                      >
                        Open
                        <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>

          {totalRuns >= 20 && (
            <p className="text-center text-[11px] font-bold uppercase tracking-wider text-[#6A7883]">
              Showing most recent 20 sessions
            </p>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-500">
        <Headset className="h-4 w-4 text-slate-400" aria-hidden />
        Sessions refresh automatically once your interview wraps and is scored.
      </div>

      <ModuleTourWrapper moduleId="interview" enabled={true} />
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
