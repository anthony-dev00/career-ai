"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GitBranch,
  History as HistoryIcon,
  PenSquare,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { RewindDialog } from "@/components/curriculum/admin-docs/rewind-dialog";
import { TagVersionDialog } from "@/components/curriculum/admin-docs/tag-version-dialog";
import type {
  BranchRow,
  ConsolidatedPersona,
  DocMeta,
  VersionRow,
} from "./types";

interface DocSidebarPaneProps {
  doc: DocMeta;
  versions: VersionRow[];
  branches: BranchRow[];
  persona: ConsolidatedPersona;
}

const STATUS_TONE: Record<BranchRow["status"], string> = {
  OPEN: "border-emerald-200 bg-emerald-50 text-emerald-700",
  MERGED: "border-violet-200 bg-violet-50 text-violet-700",
  ABANDONED: "border-zinc-200 bg-zinc-50 text-zinc-600",
};

function shortId(s: string, n = 10) {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
function formatTs(iso: string) {
  return iso.replace("T", " ").slice(0, 19);
}

/**
 * Right pane — GitHub "About" + Tags + Branches summary.
 * Comparable in role to GitHub's About card + Releases card on a repo
 * page, plus a Branches teaser that links into the Branches tab.
 */
export function DocSidebarPane({
  doc,
  versions,
  branches,
  persona,
}: DocSidebarPaneProps) {
  const isAdmin = persona.kind === "admin";
  const editHref =
    persona.kind === "admin"
      ? `/admin/curriculum/docs/${doc.id}/edit`
      : `/curriculum/manage/classes/${persona.classId}/lessons/${persona.lessonId}/edit`;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeFrom = searchParams.get("from") ?? null;
  const activeTo = searchParams.get("to") ?? null;

  const pinVersion = (id: string, side: "from" | "to") => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.set(side, id);
    sp.set("tab", "compare");
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const openBranches = branches.filter((b) => b.status === "OPEN");

  return (
    <ScrollArea className="h-full">
      <div className="space-y-5 px-4 py-4 text-sm">
        {/* ── Actions ─────────────────────────────────────────── */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Actions
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button
              asChild
              size="sm"
              variant="default"
              className="gap-1.5"
            >
              <Link href={editHref}>
                <PenSquare className="h-4 w-4" />
                Open editor
              </Link>
            </Button>
            {isAdmin ? (
              <>
                <TagVersionDialog docId={doc.id} />
                <RewindDialog
                  docId={doc.id}
                  versions={versions.map((v) => ({
                    id: v.id,
                    name: v.name,
                    createdAt: v.createdAt,
                  }))}
                />
              </>
            ) : null}
          </div>
        </section>

        <Separator />

        {/* ── About ───────────────────────────────────────────── */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            About
          </h3>
          <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Scope</dt>
            <dd className="font-mono">{doc.scope}</dd>
            <dt className="text-muted-foreground">Target</dt>
            <dd className="font-mono">{doc.targetType}</dd>
            <dt className="text-muted-foreground">Target ID</dt>
            <dd className="truncate font-mono">{shortId(doc.targetId)}</dd>
            <dt className="text-muted-foreground">Doc ID</dt>
            <dd className="flex items-center gap-1.5 truncate font-mono">
              {shortId(doc.id)}
              <CopyBtn value={doc.id} label="Copy doc id" />
            </dd>
            <dt className="text-muted-foreground">Hash</dt>
            <dd className="flex items-center gap-1.5 truncate font-mono">
              {doc.contentHashShort}…
              <CopyBtn value={doc.contentHashFull} label="Copy full hash" />
            </dd>
            {doc.parentDocId ? (
              <>
                <dt className="text-muted-foreground">Parent</dt>
                <dd className="font-mono">
                  <Link
                    className="text-primary hover:underline"
                    href={`/admin/curriculum/docs/${doc.parentDocId}`}
                  >
                    {shortId(doc.parentDocId)}
                  </Link>
                </dd>
              </>
            ) : null}
            <dt className="text-muted-foreground">Updated</dt>
            <dd className="font-mono text-xs text-muted-foreground">
              {formatTs(doc.updatedAt)}
            </dd>
          </dl>
        </section>

        <Separator />

        {/* ── Versions (Tags) ─────────────────────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Releases · Tags
            </h3>
            <Badge variant="secondary" className="h-5 text-xs">
              {versions.length}
            </Badge>
          </div>
          {versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tagged versions yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {versions.slice(0, 8).map((v) => {
                const isFrom = v.id === activeFrom;
                const isTo = v.id === activeTo;
                return (
                  <li
                    key={v.id}
                    className={cn(
                      "group rounded-md border bg-background px-2.5 py-2 transition-colors",
                      isFrom && "border-amber-300 bg-amber-50/60",
                      isTo && "border-blue-300 bg-blue-50/60",
                      !isFrom && !isTo && "hover:bg-muted/60",
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate font-mono text-sm text-foreground">
                        {v.name}
                      </span>
                      {isFrom ? (
                        <Badge className="ml-1 h-5 border-amber-300 bg-amber-100 px-1.5 text-[10px] uppercase tracking-wide text-amber-900">
                          From
                        </Badge>
                      ) : null}
                      {isTo ? (
                        <Badge className="ml-1 h-5 border-blue-300 bg-blue-100 px-1.5 text-[10px] uppercase tracking-wide text-blue-900">
                          To
                        </Badge>
                      ) : null}
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                        {formatTs(v.createdAt).slice(5, 16)}
                      </span>
                    </div>
                    <div className="mt-1 flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-amber-700"
                        onClick={() => pinVersion(v.id, "from")}
                      >
                        <ArrowDown className="h-3 w-3" />
                        as From
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-blue-700"
                        onClick={() => pinVersion(v.id, "to")}
                      >
                        <ArrowUp className="h-3 w-3" />
                        as To
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {versions.length > 8 ? (
            <p className="text-xs text-muted-foreground">
              + {versions.length - 8} older · open the History tab for full list
            </p>
          ) : null}
        </section>

        {isAdmin ? <Separator /> : null}

        {/* ── Branches (admin only) ───────────────────────────── */}
        {isAdmin ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Branches
            </h3>
            <Badge variant="secondary" className="h-5 text-xs">
              {openBranches.length} open
            </Badge>
          </div>
          {branches.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No branches. Use the picker up top to start a regen branch.
            </p>
          ) : (
            <ul className="space-y-1">
              {branches.slice(0, 6).map((b) => (
                <li
                  key={b.id}
                  className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5"
                >
                  <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="truncate font-mono text-sm">{b.name}</span>
                  <Badge
                    variant="outline"
                    className={cn("ml-auto h-5 text-xs", STATUS_TONE[b.status])}
                  >
                    {b.status.toLowerCase()}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="w-full justify-start text-sm"
          >
            <Link
              href={`/admin/curriculum/docs/${doc.id}?tab=branches`}
              className="gap-1.5"
            >
              <GitBranch className="h-3.5 w-3.5" />
              View all branches →
            </Link>
          </Button>
        </section>
        ) : null}

        <Separator />

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <HistoryIcon className="h-3.5 w-3.5" />
          Full timeline + snapshots live in the History tab.
        </p>
      </div>
    </ScrollArea>
  );
}

function CopyBtn({ value, label }: { value: string; label: string }) {
  return (
    <button
      type="button"
      title={label}
      onClick={() => void navigator.clipboard?.writeText(value)}
      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  );
}
