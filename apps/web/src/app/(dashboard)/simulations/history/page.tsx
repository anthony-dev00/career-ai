import { redirect } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { isSimulationResultsAvailable } from "@/lib/simulations/results-availability";
import { getMembershipForUser } from "@/lib/server/organizations";

import { SimulationHistoryListClient } from "./SimulationHistoryListClient";

export default async function SimulationsHistoryPage() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(session.user.id);

  const simulations = await prisma.simulationSession.findMany({
    where: {
      userId: session.user.id,
      organizationId: membership.organizationId,
    },
    orderBy: { createdAt: "desc" },
    include: {
      generationJob: { select: { status: true, phase: true } },
      tasks: {
        select: {
          id: true,
          _count: { select: { scenes: true } },
          scenes: {
            select: {
              type: true,
              progress: {
                where: { userId: session.user.id },
                select: { completed: true },
                take: 1,
              },
              scores: {
                where: { userId: session.user.id },
                orderBy: { updatedAt: "desc" },
                take: 1,
                select: { status: true },
              },
            },
          },
        },
      },
    },
  });

  const runs = simulations.map((entry) => {
    const resultsAvailable = isSimulationResultsAvailable(
      entry.tasks.map((task) => ({
        scenes: task.scenes.map((scene) => ({
          type: scene.type,
          completed: scene.progress[0]?.completed ?? false,
          scoreStatus: scene.scores[0]?.status ?? null,
        })),
      })),
    );
    const sceneCount = entry.tasks.reduce((sum, task) => sum + task._count.scenes, 0);
    const scoreValue =
      entry.overallScore !== null ? Math.round(entry.overallScore) : null;

    return {
      id: entry.id,
      role: entry.role,
      overallScore: entry.overallScore,
      updatedAt: entry.updatedAt,
      tasks: entry.tasks,
      generationJob: entry.generationJob,
      resultsAvailable,
      status: deriveStatus(entry.generationJob?.status, sceneCount, resultsAvailable),
      sceneCount,
      scoreLabel: scoreValue !== null ? `${scoreValue}/100` : "—/100",
      updatedLabel: formatDistanceToNow(entry.updatedAt, { addSuffix: true }),
    };
  });

  const totalRuns = runs.length;
  const completedRuns = runs.filter((entry) => entry.resultsAvailable).length;

  return (
    <SimulationHistoryListClient
      runs={runs}
      totalCount={totalRuns}
      completedCount={completedRuns}
    />
  );
}

function deriveStatus(
  jobStatus: string | null | undefined,
  sceneCount: number,
  resultsAvailable: boolean,
): { label: string; className: string } {
  if (jobStatus === "running") {
    return {
      label: "Generating",
      className:
        "inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700",
    };
  }
  if (jobStatus === "error") {
    return {
      label: "Generation failed",
      className:
        "inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700",
    };
  }
  if (sceneCount === 0) {
    return {
      label: "Waiting for draft",
      className:
        "inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600",
    };
  }
  if (!resultsAvailable) {
    return {
      label: "In progress",
      className:
        "inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700",
    };
  }
  return {
    label: "Completed",
    className:
      "inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700",
  };
}
