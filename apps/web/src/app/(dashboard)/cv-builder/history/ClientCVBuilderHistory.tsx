"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { FileText, ArrowRight, Trash2, Loader2 } from "lucide-react";
import type { BuilderHistoryRecord } from "@/lib/cv/builderHistory.types";
import { listBuilderHistory, deleteBuilderHistory } from "@/lib/cv/builderHistory";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

export function ClientCVBuilderHistory() {
  const [entries, setEntries] = useState<BuilderHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const data = await listBuilderHistory();
      setEntries(data);
    } catch {
      // IndexedDB read failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleDelete = async (sessionId: string) => {
    try {
      await deleteBuilderHistory(sessionId);
    } finally {
      setDeleteConfirmId(null);
      await loadHistory();
    }
  };

  // Calculate overall completion percentage for an entry
  const getCompletionPercent = (entry: BuilderHistoryRecord): number => {
    const values = Object.values(entry.sectionCompletion);
    if (values.length === 0) return 0;
    return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section header card. Title is an h2 because the shell layout owns
          the page-level h1 ("Resume Builder"). */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Build History</h2>
              <p className="text-sm text-slate-500">
                Resume past drafts or start a new one.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-emerald-50 px-3 py-1">
              <p className="text-xs font-semibold text-emerald-700">
                Total: {entries.length}
              </p>
            </div>
            <Link
              href="/cv-builder/new"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(51,93,211,0.25)] transition hover:bg-blue-800"
            >
              Start New Build
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Empty state OR list — single tour anchor wraps both branches so the
          Resume Builder module tour can highlight the history area whether
          the user has saved drafts yet or not. */}
      <div data-tour="cv-builder-history-list">
      {entries.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-blue-700">
            <FileText className="h-8 w-8" />
          </div>
          <h3 className="mb-2 text-lg font-semibold text-slate-900">No builds yet</h3>
          <p className="mb-4 text-sm text-slate-500">
            Start building your resume from scratch.
          </p>
          <Link
            href="/cv-builder/new"
            className="inline-flex items-center gap-2 rounded-lg border border-blue-700 bg-white px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            Build My Resume
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        /* Entry List */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">Title</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">Date</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">Template</th>
                <th className="px-4 py-3 text-xs font-bold uppercase tracking-[0.06em] text-slate-500">Completion</th>
                <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-[0.06em] text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const completion = getCompletionPercent(entry);
                const displayTitle = entry.title || `Build ${entry.sessionId.slice(0, 8)}`;
                const displayDate = entry.updatedAt ?? entry.createdAt;
                const isConfirming = deleteConfirmId === entry.sessionId;

                return (
                  <tr key={entry.sessionId} className="border-b border-slate-200 last:border-b-0 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                          <FileText className="h-4 w-4" />
                        </div>
                        <p className="font-semibold text-slate-900">{displayTitle}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDistanceToNow(new Date(displayDate), { addSuffix: true })}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {entry.templateId === "blank" ? "Blank" : entry.templateId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Progress value={completion} className="h-2 w-16" />
                        <span className="text-xs font-semibold text-blue-700">{completion}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/cv-builder/${entry.sessionId}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800"
                        >
                          Resume
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleDelete(entry.sessionId)}
                            >
                              Confirm
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setDeleteConfirmId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete build ${displayTitle}`}
                            className="h-7 px-2 text-xs text-red-700 hover:bg-red-50"
                            onClick={() => setDeleteConfirmId(entry.sessionId)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </div>
  );
}
