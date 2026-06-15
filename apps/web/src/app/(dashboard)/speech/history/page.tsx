import Link from "next/link";
import { redirect } from "next/navigation";
import { FileAudio } from "lucide-react";

import { AnalysisHistory } from "@/components/speech";
import { Button } from "@/components/ui/button";
import { ModuleEmptyStateCard } from "@/components/dashboard/ModuleEmptyStateCard";
import { NoCompletedRunsBanner } from "@/components/dashboard/NoCompletedRunsBanner";
import { getAuthenticatedUser, getSpeechHistory } from "@/lib/server/speech-data";
import { getMembershipForUser } from "@/lib/server/organizations";

interface HistoryPageSearchParams {
  searchParams: Promise<{
    limit?: string;
    offset?: string;
    sortBy?: "date" | "score" | "duration";
    search?: string;
  }>;
}

export default async function SpeechHistoryPage({
  searchParams,
}: HistoryPageSearchParams) {
  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>;
  try {
    user = await getAuthenticatedUser();
  } catch {
    redirect("/auth/signin");
  }

  const {
    limit = "20",
    offset = "0",
    sortBy = "date",
    search,
  } = await searchParams;

  const membership = await getMembershipForUser(user.id);
  const organizationId = membership.organizationId;

  const historyData = await getSpeechHistory(user.id, organizationId, {
    limit: parseInt(limit, 10),
    offset: parseInt(offset, 10),
    sortBy,
    search,
  });

  const { entries: history } = historyData;
  const totalRuns = history.length;
  const completedRuns = history.filter(
    (entry) => typeof entry.overallScore === "number" || Boolean(entry.finalResult),
  ).length;

  return (
    <div className="flex flex-col gap-6" data-tour="speech-history">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          asChild
          variant="outline"
          className="rounded-lg border-blue-200 bg-blue-100 text-slate-900"
        >
          <Link href="/speech/history">
            <FileAudio className="mr-2 h-4 w-4" />
            Refresh
          </Link>
        </Button>
      </div>

      {totalRuns === 0 ? (
        <ModuleEmptyStateCard module="speech" />
      ) : (
        <div className="space-y-4">
          {completedRuns === 0 ? <NoCompletedRunsBanner module="speech" /> : null}
          <AnalysisHistory history={history} showFilters={false} />
        </div>
      )}

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-500">
        <FileAudio className="h-4 w-4 text-slate-400" />
        Sessions refresh automatically once analysis finishes scoring your audio.
      </div>
    </div>
  );
}
