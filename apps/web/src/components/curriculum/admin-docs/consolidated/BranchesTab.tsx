"use client";

import { useState } from "react";
import Link from "next/link";
import {
  GitBranch,
  GitMerge,
  Trash2,
  Pencil,
  Sparkles,
  GitCompare,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { RegenBranchDialog } from "@/components/curriculum/admin-docs/regen-branch-dialog";
import { BranchActionDialog } from "./BranchActionDialog";
import type { BranchRow } from "./types";

interface BranchesTabProps {
  docId: string;
  branches: BranchRow[];
}

type Filter = "all" | "open" | "merged" | "abandoned";

const STATUS_TONE: Record<BranchRow["status"], string> = {
  OPEN: "border-emerald-200 bg-emerald-50 text-emerald-700",
  MERGED: "border-violet-200 bg-violet-50 text-violet-700",
  ABANDONED: "border-zinc-200 bg-zinc-50 text-zinc-600",
};
const STATUS_LABEL: Record<BranchRow["status"], string> = {
  OPEN: "Open",
  MERGED: "Merged",
  ABANDONED: "Abandoned",
};
const STATUS_DOT: Record<BranchRow["status"], string> = {
  OPEN: "bg-emerald-500",
  MERGED: "bg-violet-500",
  ABANDONED: "bg-zinc-400",
};

/**
 * GitHub-style branches page.
 *
 * Top toolbar: New-branch button + filter pills + search.
 * Body: stack of branch rows, each with status pill and contextual
 * actions (Open editor · Compare · Merge · Abandon).
 */
export function BranchesTab({ docId, branches }: BranchesTabProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [actionTarget, setActionTarget] = useState<{
    branch: BranchRow;
    kind: "merge" | "abandon" | "regen";
  } | null>(null);

  const counts = {
    all: branches.length,
    open: branches.filter((b) => b.status === "OPEN").length,
    merged: branches.filter((b) => b.status === "MERGED").length,
    abandoned: branches.filter((b) => b.status === "ABANDONED").length,
  };

  const filtered = branches
    .filter((b) => {
      if (filter === "open") return b.status === "OPEN";
      if (filter === "merged") return b.status === "MERGED";
      if (filter === "abandoned") return b.status === "ABANDONED";
      return true;
    })
    .filter((b) =>
      query.trim()
        ? b.name.toLowerCase().includes(query.trim().toLowerCase())
        : true,
    );

  return (
    <div className="flex h-full flex-col">
      {/* ── Toolbar ─────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 border-b bg-card/40 px-4 py-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search branches…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-8 text-sm"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md border bg-background p-0.5 text-sm">
          <FilterPill
            active={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All <Counter>{counts.all}</Counter>
          </FilterPill>
          <FilterPill
            active={filter === "open"}
            onClick={() => setFilter("open")}
          >
            <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Open <Counter>{counts.open}</Counter>
          </FilterPill>
          <FilterPill
            active={filter === "merged"}
            onClick={() => setFilter("merged")}
          >
            <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-violet-500" />
            Merged <Counter>{counts.merged}</Counter>
          </FilterPill>
          <FilterPill
            active={filter === "abandoned"}
            onClick={() => setFilter("abandoned")}
          >
            <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-zinc-400" />
            Abandoned <Counter>{counts.abandoned}</Counter>
          </FilterPill>
        </div>

        <RegenBranchDialog docId={docId} />
      </div>

      {/* ── List ────────────────────────────────────────────────── */}
      <ScrollArea className="flex-1">
        {filtered.length === 0 ? (
          <div className="grid place-items-center px-6 py-16 text-center">
            <GitBranch className="mb-3 h-8 w-8 text-muted-foreground/70" />
            <p className="text-sm font-medium text-foreground">
              {branches.length === 0
                ? "No branches yet"
                : "No branches match the current filter"}
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {branches.length === 0
                ? "Branches let you try wholesale AI regenerations safely off main. Start one with the button above."
                : "Try a different filter or clear the search."}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {filtered.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span
                  className={cn(
                    "inline-block h-2 w-2 rounded-full",
                    STATUS_DOT[b.status],
                  )}
                  aria-hidden
                />
                <GitBranch className="h-4 w-4 text-muted-foreground" />
                <Link
                  href={
                    b.status === "OPEN"
                      ? `/admin/curriculum/docs/${docId}/branches/${b.id}`
                      : `/admin/curriculum/docs/${docId}?tab=history`
                  }
                  className="truncate font-mono text-sm font-medium text-foreground hover:text-primary hover:underline"
                >
                  {b.name}
                </Link>
                <Badge
                  variant="outline"
                  className={cn("h-6 px-2 text-xs", STATUS_TONE[b.status])}
                >
                  {STATUS_LABEL[b.status]}
                </Badge>
                {b.parentBranchId ? (
                  <span className="text-xs text-muted-foreground">
                    forked from{" "}
                    <code className="rounded bg-muted px-1 py-0.5 font-mono">
                      {b.parentBranchId.slice(0, 8)}
                    </code>
                  </span>
                ) : null}
                {b.mergedAt ? (
                  <span className="text-xs text-muted-foreground">
                    merged {b.mergedAt.replace("T", " ").slice(0, 16)}
                  </span>
                ) : null}

                <div className="ml-auto flex items-center gap-1">
                  {b.status === "OPEN" ? (
                    <>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5"
                      >
                        <Link
                          href={`/admin/curriculum/docs/${docId}/branches/${b.id}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Open
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5"
                        onClick={() =>
                          setActionTarget({ branch: b, kind: "regen" })
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Run regen
                      </Button>
                      <Separator orientation="vertical" className="mx-1 h-5" />
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() =>
                          setActionTarget({ branch: b, kind: "merge" })
                        }
                      >
                        <GitMerge className="h-3.5 w-3.5" />
                        Merge
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 gap-1.5 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                        onClick={() =>
                          setActionTarget({ branch: b, kind: "abandon" })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Abandon
                      </Button>
                    </>
                  ) : (
                    <Button
                      asChild
                      size="sm"
                      variant="ghost"
                      className="h-8 gap-1.5 text-muted-foreground"
                      title="View activity for this branch"
                    >
                      <Link
                        href={`/admin/curriculum/docs/${docId}?tab=history`}
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        View activity
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>

      {actionTarget ? (
        <BranchActionDialog
          docId={docId}
          branch={actionTarget.branch}
          kind={actionTarget.kind}
          open
          onOpenChange={(open) => {
            if (!open) setActionTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded px-2.5 py-1 text-sm transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-muted",
      )}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function Counter({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-0.5 rounded-full bg-current/10 px-1.5 text-[11px] font-medium opacity-75">
      {children}
    </span>
  );
}
