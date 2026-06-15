"use client";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  FileText,
  GitCommit,
  Sparkles,
  Wand2,
  WandSparkles,
  Wrench,
} from "lucide-react";
import type { SnapshotRow, UpdateRow } from "./types";

interface DocHistoryTabProps {
  updates: UpdateRow[];
  snapshots: SnapshotRow[];
}

function formatTs(iso: string) {
  return iso.replace("T", " ").slice(0, 19);
}
function truncate(value: string | null | undefined, max = 140) {
  if (!value) return "—";
  return value.length > max ? value.slice(0, max) + "…" : value;
}
const KIND_TONE: Record<string, string> = {
  HUMAN: "border-blue-200 bg-blue-50 text-blue-700",
  AI_INLINE: "border-violet-200 bg-violet-50 text-violet-700",
  AI_ELEMENT: "border-violet-200 bg-violet-50 text-violet-700",
  AI_WHOLESALE: "border-rose-200 bg-rose-50 text-rose-700",
  SYSTEM: "border-zinc-200 bg-zinc-50 text-zinc-600",
};
const KIND_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  HUMAN: GitCommit,
  AI_INLINE: WandSparkles,
  AI_ELEMENT: Wand2,
  AI_WHOLESALE: Sparkles,
  SYSTEM: Wrench,
};

/**
 * GitHub-flavored commit-list look for the doc's update timeline,
 * followed by a snapshot ledger for power users.
 */
export function DocHistoryTab({ updates, snapshots }: DocHistoryTabProps) {
  return (
    <ScrollArea className="h-full">
      <div className="space-y-6 px-6 py-5">
        {/* ── Timeline ────────────────────────────────────────── */}
        <section>
          <header className="mb-3 flex items-baseline justify-between">
            <h3 className="text-base font-semibold text-foreground">
              Timeline
            </h3>
            <span className="text-sm text-muted-foreground">
              Showing the last {updates.length} update
              {updates.length === 1 ? "" : "s"}
            </span>
          </header>

          {updates.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              No updates yet.
            </p>
          ) : (
            <ol className="overflow-hidden rounded-md border bg-card">
              {updates.map((u, i) => {
                const Icon = KIND_ICON[u.kind] ?? GitCommit;
                return (
                  <li
                    key={u.id}
                    className={cn(
                      "flex items-start gap-3 px-4 py-3 text-sm",
                      i > 0 && "border-t",
                    )}
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background">
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {truncate(u.summary)}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 font-mono text-[11px]",
                            KIND_TONE[u.kind] ??
                              "border-border bg-muted text-muted-foreground",
                          )}
                        >
                          {u.kind}
                        </Badge>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="font-mono">{formatTs(u.createdAt)}</span>
                        <span>
                          author{" "}
                          <span
                            className="font-medium text-foreground"
                            title={u.authorEmail ?? u.authorId ?? "system"}
                          >
                            {u.authorName ??
                              u.authorEmail ??
                              (u.authorId ? "deleted user" : "system")}
                          </span>
                        </span>
                        <span>
                          on{" "}
                          <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                            {u.branchId ? u.branchId.slice(0, 10) : "main"}
                          </code>
                        </span>
                        <span className="font-mono">{u.size} bytes</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* ── Snapshots ───────────────────────────────────────── */}
        <section>
          <header className="mb-3 flex items-baseline justify-between">
            <h3 className="text-base font-semibold text-foreground">
              Snapshots
            </h3>
            <span className="text-sm text-muted-foreground">
              {snapshots.length} total
            </span>
          </header>

          {snapshots.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              No snapshots yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border bg-card">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">When</th>
                    <th className="px-4 py-2 font-medium">Branch</th>
                    <th className="px-4 py-2 font-medium">State vector</th>
                    <th className="px-4 py-2 font-medium">Blob</th>
                    <th className="px-4 py-2 font-medium">Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {snapshots.map((s) => (
                    <tr key={s.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        {formatTs(s.createdAt)}
                      </td>
                      <td className="px-4 py-2 text-sm">
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {s.branchId ? s.branchId.slice(0, 10) : "main"}
                        </code>
                      </td>
                      <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        {s.stateVectorHex
                          ? s.stateVectorHex.slice(0, 24) + "…"
                          : "—"}
                      </td>
                      <td className="px-4 py-2 font-mono text-xs">
                        {s.blobBytes}B
                      </td>
                      <td className="px-4 py-2 font-mono text-xs">
                        {s.contentHash.slice(0, 12)}…
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="flex items-center gap-2 rounded-md border border-dashed bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          <FileText className="h-4 w-4" />
          Both lists update live after every save, merge, or AI regen.
        </div>
      </div>
    </ScrollArea>
  );
}
