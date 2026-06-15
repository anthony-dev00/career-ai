import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { FileText, ArrowRight, CheckCircle2 } from "lucide-react";

import { getServerSession } from "@/lib/auth/server";
import { getUserAnalysisSessions } from "@/lib/cv/analysisQueries";
import { getMembershipForUser } from "@/lib/server/organizations";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";

export const dynamic = "force-dynamic";

export default async function CVHistoryPage() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  let membership;
  try {
    membership = await getMembershipForUser(session.user.id);
  } catch {
    redirect("/dashboard");
  }

  if (!membership) {
    redirect("/dashboard");
  }

  const history = await getUserAnalysisSessions(session.user.id, membership.organizationId);
  const totalRuns = history.length;

  return (
    <div className="space-y-6" data-tour="cv-history">
      {/* Header Card */}
      <div className="rounded-md border border-[#E1E5E8] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[#E0EBF5] text-[#2B7ABC]">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-[#2D3B45]">Resume History</h1>
              <p className="text-sm text-[#6B7780]">
                View every resume run and reopen any session instantly.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-[#DCEEDD] px-3 py-1">
              <p className="text-xs font-semibold text-[#00AC18]">Total: {totalRuns}</p>
            </div>
            <Link
              href="/cv/new"
              className="inline-flex items-center gap-2 rounded-sm bg-[#2B7ABC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F5A99]"
            >
              Start New Resume Run
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {totalRuns === 0 ? (
        <div className="rounded-md border border-[#E1E5E8] bg-white p-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E0EBF5] text-[#2B7ABC] mx-auto mb-4">
            <FileText className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-semibold text-[#2D3B45] mb-2">No analyses yet</h3>
          <p className="text-sm text-[#6B7780] mb-4">
            Upload your resume to get AI-powered feedback and insights.
          </p>
          <Link
            href="/cv/new"
            className="inline-flex items-center gap-2 rounded-sm border border-[#2B7ABC] bg-white px-4 py-2 text-sm font-semibold text-[#2B7ABC] hover:bg-[#F0F6FB]"
          >
            Analyze My Resume
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        /* Session List */
        <div className="rounded-md border border-[#E1E5E8] bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E1E5E8] bg-[#F2F4F4] text-left">
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-[#6B7780]">File</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-[#6B7780]">Uploaded</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-[#6B7780]">Score</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-[#6B7780]">Status</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-[0.06em] text-[#6B7780]">Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => {
                const score =
                  entry.analysis?.analysis_data?.analysis?.overall?.score ??
                  entry.analysis?.overall_score ??
                  null;
                const scoreValue = typeof score === "number" ? Math.round(score) : null;
                const label = entry.file_name || `Session #${history.indexOf(entry) + 1}`;

                const metadata = entry.analysis?.analysis_data?.analysis?.metadata as
                  | { target_role?: string; target_focus?: string }
                  | undefined;
                const cluster = metadata?.target_focus;
                const role = metadata?.target_role;

                return (
                  <tr key={entry.id} className="border-b border-[#E1E5E8] last:border-b-0 hover:bg-[#F5F5F5]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#E0EBF5] text-[#2B7ABC]">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-semibold text-[#2D3B45]">{label}</p>
                          {(cluster || role) && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {cluster && (
                                <span className="rounded-full bg-[#F0F6FB] px-2 py-0.5 text-xs font-medium text-[#2B7ABC]">
                                  {cluster}
                                </span>
                              )}
                              {role && (
                                <span className="rounded-full bg-[#FFF5E9] px-2 py-0.5 text-xs font-medium text-[#8A680F]">
                                  {role}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#6B7780]">
                      {formatDistanceToNow(
                        entry.updated_at && !isNaN(new Date(entry.updated_at).getTime())
                          ? new Date(entry.updated_at)
                          : new Date(entry.created_at ?? Date.now()),
                        { addSuffix: true }
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {scoreValue != null ? (
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-[#2B7ABC]">{scoreValue}</span>
                          <span className="text-xs text-[#6B7780]">/100</span>
                        </div>
                      ) : (
                        <span className="text-[#6B7780]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {entry.status === "completed" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCEEDD] px-2.5 py-1 text-xs font-semibold text-[#00AC18]">
                          <CheckCircle2 className="h-3 w-3" />
                          Completed
                        </span>
                      ) : entry.status === "processing" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE4A8] px-2.5 py-1 text-xs font-semibold text-[#7B5300]">
                          Processing
                        </span>
                      ) : entry.status === "error" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE4E5] px-2.5 py-1 text-xs font-semibold text-[#8C0014]">
                          Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F4F4] px-2.5 py-1 text-xs font-semibold text-[#6B7780]">
                          Waiting
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {entry.status === "completed" && (
                          <Link
                            href={`/cv/${entry.id}/builder`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-sm border border-[#2B7ABC] px-3 py-1.5 text-xs font-semibold text-[#2B7ABC] hover:bg-[#F0F6FB]"
                          >
                            Open Builder
                          </Link>
                        )}
                        <Link
                          href={`/cv/${entry.id}`}
                          className="inline-flex items-center gap-1.5 rounded-sm bg-[#2B7ABC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F5A99]"
                        >
                          Open Analysis
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ModuleTourWrapper moduleId="cv" enabled={true} />
    </div>
  );
}
