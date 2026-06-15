"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { Button, Text } from "@instructure/ui";
import { ModuleEmptyStateCard } from "@/components/dashboard/ModuleEmptyStateCard";
import { NoCompletedRunsBanner } from "@/components/dashboard/NoCompletedRunsBanner";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";
import { StartTutorialButton } from "@/components/interview/StartTutorialButton";

type RunEntry = {
  id: string;
  role: string | null;
  overallScore: number | null;
  updatedAt: Date;
  tasks: { _count: { scenes: number } }[];
  generationJob: { status: string } | null;
  resultsAvailable: boolean;
  status: { label: string; className: string };
  sceneCount: number;
  scoreLabel: string;
  updatedLabel: string;
};

export function SimulationHistoryListClient({
  runs,
  totalCount,
  completedCount,
}: {
  runs: RunEntry[];
  totalCount: number;
  completedCount: number;
}) {
  const router = useRouter();

  return (
    <div className="space-y-6" data-tour="simulation-history">
      <header className="rounded-[16px] border border-white/60 bg-white/80 p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <Text as="p" weight="bold" size="small">Simulation History</Text>
            <Text as="p" size="small" color="secondary">
              Review every simulation run, including drafts and in-progress generations.
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <StartTutorialButton moduleId="simulation" />
            <Button color="primary" size="small" onClick={() => router.push("/simulations/new")}>
              Start New Simulation Run
            </Button>
          </div>
        </div>
      </header>

      {totalCount === 0 ? (
        <ModuleEmptyStateCard module="simulation" />
      ) : (
        <div className="space-y-4">
          {completedCount === 0 ? <NoCompletedRunsBanner module="simulation" /> : null}
          <div className="rounded-[16px] border border-white/60 bg-white/80 shadow-sm">
            <div className="divide-y divide-slate-200 px-6 py-2">
              {runs.map((entry) => (
                <article key={entry.id} className="py-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border border-[#d8ddfb] bg-[#eef2ff] text-[#335dd3]">
                        <span className="text-[10px] font-semibold uppercase text-slate-500">Score</span>
                        <span className="text-sm font-semibold">{entry.scoreLabel}</span>
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {entry.role ?? "Untitled run"}
                          </p>
                          <span className={entry.status.className}>{entry.status.label}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>Updated {entry.updatedLabel}</span>
                          <span className="h-1 w-1 rounded-full bg-slate-300" />
                          <span>
                            Score:{" "}
                            {entry.overallScore !== null ? Math.round(entry.overallScore) : "Pending"}
                          </span>
                          <span className="h-1 w-1 rounded-full bg-slate-300" />
                          <span>Tasks: {entry.tasks.length}</span>
                          <span className="h-1 w-1 rounded-full bg-slate-300" />
                          <span>Total Scenes: {entry.sceneCount}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        color="secondary"
                        size="small"
                        href={`/simulations/${entry.id}`}
                        as="a"
                        renderIcon={<ArrowUpRight className="h-4 w-4" />}
                      >
                        Open simulation
                      </Button>
                      {entry.resultsAvailable ? (
                        <Button
                          color="primary"
                          size="small"
                          href={`/simulations/${entry.id}/results`}
                          as="a"
                          renderIcon={<ArrowUpRight className="h-4 w-4" />}
                        >
                          Open results
                        </Button>
                      ) : (
                        <Button size="small" color="secondary" interaction="disabled">
                          Results pending
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 pb-5 pt-3 text-xs text-slate-500">
              <span>
                Showing {totalCount === 0 ? 0 : 1}–{totalCount} of {totalCount} runs
              </span>
              <span className="flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                Runs update automatically once a scene is drafted or scored.
              </span>
            </div>
          </div>
        </div>
      )}
      <ModuleTourWrapper moduleId="simulation" enabled={true} />
    </div>
  );
}
