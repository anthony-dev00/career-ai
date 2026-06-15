import { redirect } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

import { getServerSession } from "@/lib/auth/server";
import {
  computeOverallAverage,
  computeScoreAverages,
} from "@/lib/interview-metrics";
import { prisma } from "@/lib/prisma";
import { HistoryClient, type HistoryRowData } from "./HistoryClient";

export const dynamic = "force-dynamic";

function formatDuration(startedAt: Date, endedAt: Date): string {
  const ms = Math.max(0, endedAt.getTime() - startedAt.getTime());
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  if (minutes === 0) return `${seconds}s`;
  if (minutes < 60)
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
}

function deriveInterviewStatus(status: string): {
  label: string;
  variant: "complete" | "failed" | "progress";
} {
  if (status === "completed") return { label: "Complete", variant: "complete" };
  if (status === "failed" || status === "error" || status === "errored")
    return { label: "Failed", variant: "failed" };
  return { label: "In progress", variant: "progress" };
}

export default async function InterviewHistoryPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const interviews = await prisma.interviewSession.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      transcripts: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
      scores: {
        orderBy: { createdAt: "desc" },
      },
      _count: {
        select: { transcripts: true, scores: true, webhookEvents: true },
      },
    },
  });

  const totalRuns = interviews.length;
  const completedRuns = interviews.filter(
    (entry) => entry._count.scores > 0,
  ).length;

  const rows: HistoryRowData[] = interviews.map((interview, index) => {
    const averages = computeScoreAverages(interview.scores);
    const overallAverage = computeOverallAverage(averages);
    const roundedScore =
      overallAverage !== null ? Math.round(overallAverage) : null;
    const duration =
      interview.startedAt && interview.endedAt
        ? formatDuration(interview.startedAt, interview.endedAt)
        : "—";
    const createdDistance = formatDistanceToNow(interview.createdAt, {
      addSuffix: true,
    });
    const status = deriveInterviewStatus(interview.status);
    const metadata =
      typeof interview.metadata === "object" &&
      !Array.isArray(interview.metadata) &&
      interview.metadata !== null
        ? (interview.metadata as Record<string, unknown>)
        : null;
    const dynamicVars =
      metadata?.dynamicVariables &&
      typeof metadata.dynamicVariables === "object" &&
      !Array.isArray(metadata.dynamicVariables)
        ? (metadata.dynamicVariables as Record<string, unknown>)
        : null;
    const clusterLabel =
      (metadata?.cluster as string) ?? (dynamicVars?.cluster as string) ?? "General";
    const roleLabel =
      (metadata?.role as string | undefined) ??
      (dynamicVars?.job_role as string | undefined);
    const clusterRoleLabel = roleLabel
      ? `${clusterLabel} · ${roleLabel}`
      : clusterLabel;
    const scorePillColor =
      roundedScore === null
        ? null
        : roundedScore >= 70
          ? ("success" as const)
          : roundedScore >= 40
            ? ("warning" as const)
            : ("danger" as const);

    return {
      id: interview.id,
      rowNum: totalRuns - index,
      clusterRoleLabel,
      cluster: clusterLabel,
      role: roleLabel ?? null,
      duration,
      timestamp: interview.createdAt.toISOString(),
      createdDistance,
      roundedScore,
      scorePillColor,
      statusLabel: status.label,
      statusVariant: status.variant,
      transcriptCount: interview._count.transcripts,
      canViewDetails: status.variant === "complete" || status.variant === "failed",
    };
  });

  return (
    <HistoryClient rows={rows} totalRuns={totalRuns} completedRuns={completedRuns} />
  );
}
