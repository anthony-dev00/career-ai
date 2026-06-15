"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Code2,
  GitBranch,
  GitCompare,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PencilLine,
  Users,
} from "lucide-react";
import { useCallback, useState } from "react";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { LessonTreePane } from "./LessonTreePane";
import { DocViewTab } from "./DocViewTab";
import { DocDiffTab } from "./DocDiffTab";
import { DocHistoryTab } from "./DocHistoryTab";
import { BranchesTab } from "./BranchesTab";
import { DocSidebarPane } from "./DocSidebarPane";
import { BranchPicker } from "./BranchPicker";
import type { ConsolidatedDocData, ConsolidatedPersona } from "./types";

interface ConsolidatedDocClientProps {
  data: ConsolidatedDocData;
  diff: {
    fromVersionId?: string;
    toVersionId?: string;
    fromText: string | null;
    toText: string | null;
  };
  /** Required — fail-open default-to-admin would leak the Branches tab
   *  and master-only actions to a teacher route that forgot to pass it. */
  persona: ConsolidatedPersona;
}

type Tab = "code" | "history" | "branches" | "compare";
const TABS: readonly Tab[] = ["code", "history", "branches", "compare"];

/**
 * GitHub-style consolidated curriculum doc page.
 *
 * Layout mimics the GitHub repo page:
 *   - top bar: back · doc title · branch picker · pane toggles
 *   - tab bar: Code · History · Branches · Compare
 *   - left:   sibling lessons tree (the "file tree")
 *   - center: active tab content
 *   - right:  About / Versions / Branches / Metadata sidebar
 */
export function ConsolidatedDocClient({
  data,
  diff,
  persona,
}: ConsolidatedDocClientProps) {
  const isAdmin = persona.kind === "admin";
  // The edit page derives org-vs-class scope from session role + class
  // membership, so `?scope=org` here was decorative (and misleading —
  // the param was never read). Build a clean URL.
  const editHref =
    persona.kind === "admin"
      ? `/admin/curriculum/docs/${data.doc.id}/edit`
      : `/curriculum/manage/classes/${persona.classId}/lessons/${persona.lessonId}/edit`;
  const backHref =
    persona.kind === "admin"
      ? "/admin/curriculum"
      : `/curriculum/manage/classes/${persona.classId}`;
  const backLabel =
    persona.kind === "admin" ? "All curriculum" : "Back to class";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = (searchParams.get("tab") ?? "code") as Tab;
  const tab: Tab = TABS.includes(tabParam) ? tabParam : "code";

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  // Viewer variant is URL-synced so a teacher can hand a co-worker a
  // link to "the student view of lesson 4" without having to explain
  // which pill to click. Defaults to admin when ?view= is missing or
  // invalid (e.g. someone hand-edits the URL).
  const rawView = searchParams.get("view");
  const viewerVariant: "admin" | "student" =
    rawView === "student" ? "student" : "admin";
  const setViewerVariant = useCallback(
    (next: "admin" | "student") => {
      const sp = new URLSearchParams(searchParams.toString());
      if (next === "admin") sp.delete("view");
      else sp.set("view", next);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // Non-admin personas hide the Branches tab and silently fall back to
  // Code if the URL still has ?tab=branches.
  const safeTab: Tab = !isAdmin && tab === "branches" ? "code" : tab;

  const setTab = (next: Tab) => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("tab", next);
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
  };

  const activeLessonId =
    data.doc.targetType === "lesson" ? data.doc.targetId : "";

  const openBranches = data.branches.filter((b) => b.status === "OPEN");

  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      {/* ──────────────────────────────────────────────────────────────
          Top bar — back / title / branch picker / pane toggles
          ────────────────────────────────────────────────────────────── */}
      <header className="flex items-center gap-3 border-b bg-card px-4 py-2.5">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href={backHref}>
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </Link>
        </Button>

        <Separator orientation="vertical" className="h-6" />

        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-foreground">
            {data.targetLabel}
          </span>
          {data.context ? (
            <span className="hidden truncate text-sm text-muted-foreground md:inline">
              · {data.context.templateName} · Grade {data.context.grade}
            </span>
          ) : null}
          <Badge
            variant="outline"
            className="ml-1 h-5 font-mono text-[11px] uppercase tracking-wide"
          >
            {data.doc.scope}
          </Badge>
        </div>

        {isAdmin ? (
          <BranchPicker docId={data.doc.id} branches={openBranches} />
        ) : null}

        <div className="ml-auto flex items-center gap-1">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5"
          >
            <Link href={editHref}>
              <PencilLine className="h-4 w-4" />
              Edit
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => setLeftOpen((o) => !o)}
            aria-label={leftOpen ? "Hide files panel" : "Show files panel"}
            title={leftOpen ? "Hide files panel" : "Show files panel"}
          >
            {leftOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => setRightOpen((o) => !o)}
            aria-label={rightOpen ? "Hide details panel" : "Show details panel"}
            title={rightOpen ? "Hide details panel" : "Show details panel"}
          >
            {rightOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </Button>
        </div>
      </header>

      {/* ──────────────────────────────────────────────────────────────
          Resizable body — files tree / main / details
          ────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup
          direction="horizontal"
          autoSaveId="curriculum-doc-panes"
        >
          {leftOpen && data.tree ? (
            <>
              <ResizablePanel
                defaultSize={18}
                minSize={12}
                maxSize={32}
                id="left"
                order={1}
              >
                <div className="h-full border-r bg-card/40">
                  <LessonTreePane
                    tree={data.tree}
                    activeLessonId={activeLessonId}
                  />
                </div>
              </ResizablePanel>
              <ResizableHandle withHandle />
            </>
          ) : null}

          <ResizablePanel defaultSize={56} minSize={32} id="center" order={2}>
            <Tabs
              value={safeTab}
              onValueChange={(v) => setTab(v as Tab)}
              className="flex h-full flex-col"
            >
              <div className="flex items-center gap-3 border-b bg-card/40 px-3">
                <TabsList className="h-11 bg-transparent p-0">
                  <GhTab value="code" icon={<Code2 className="h-4 w-4" />}>
                    Code
                  </GhTab>
                  <GhTab value="history" icon={<History className="h-4 w-4" />}>
                    History
                    <Counter>{data.updates.length}</Counter>
                  </GhTab>
                  {isAdmin ? (
                    <GhTab
                      value="branches"
                      icon={<GitBranch className="h-4 w-4" />}
                    >
                      Branches
                      <Counter>{openBranches.length}</Counter>
                    </GhTab>
                  ) : null}
                  <GhTab
                    value="compare"
                    icon={<GitCompare className="h-4 w-4" />}
                  >
                    Compare
                  </GhTab>
                </TabsList>

                {safeTab === "code" ? (
                  <div className="ml-auto flex items-center gap-1 rounded-md border bg-background p-0.5">
                    <PersonaPill
                      active={viewerVariant === "admin"}
                      onClick={() => setViewerVariant("admin")}
                      icon={<PencilLine className="h-3.5 w-3.5" />}
                    >
                      Admin
                    </PersonaPill>
                    <PersonaPill
                      active={viewerVariant === "student"}
                      onClick={() => setViewerVariant("student")}
                      icon={<Users className="h-3.5 w-3.5" />}
                    >
                      Student
                    </PersonaPill>
                  </div>
                ) : null}
              </div>

              <TabsContent
                value="code"
                className="m-0 flex-1 overflow-auto bg-background p-0"
              >
                <div
                  className={cn(
                    viewerVariant === "student"
                      ? "bg-muted/40 p-0"
                      : "mx-auto w-full max-w-4xl p-8",
                  )}
                >
                  <DocViewTab plate={data.viewPlate} variant={viewerVariant} />
                </div>
              </TabsContent>

              <TabsContent
                value="history"
                className="m-0 flex-1 overflow-hidden p-0"
              >
                <DocHistoryTab
                  updates={data.updates}
                  snapshots={data.snapshots}
                />
              </TabsContent>

              {isAdmin ? (
                <TabsContent
                  value="branches"
                  className="m-0 flex-1 overflow-hidden p-0"
                >
                  <BranchesTab docId={data.doc.id} branches={data.branches} />
                </TabsContent>
              ) : null}

              <TabsContent
                value="compare"
                className="m-0 flex-1 overflow-hidden p-0"
              >
                <DocDiffTab
                  versions={data.versions}
                  fromVersionId={diff.fromVersionId}
                  toVersionId={diff.toVersionId}
                  fromText={diff.fromText}
                  toText={diff.toText}
                />
              </TabsContent>
            </Tabs>
          </ResizablePanel>

          {rightOpen ? (
            <>
              <ResizableHandle withHandle />
              <ResizablePanel
                defaultSize={26}
                minSize={18}
                maxSize={40}
                id="right"
                order={3}
              >
                <div className="h-full border-l bg-card/40">
                  <DocSidebarPane
                    doc={data.doc}
                    versions={data.versions}
                    branches={data.branches}
                    persona={persona}
                  />
                </div>
              </ResizablePanel>
            </>
          ) : null}
        </ResizablePanelGroup>
      </div>
    </div>
  );
}

/** GitHub-style tab trigger with bottom underline + icon + counter. */
function GhTab({
  value,
  icon,
  children,
}: {
  value: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <TabsTrigger
      value={value}
      className={cn(
        "h-11 gap-2 rounded-none border-b-2 border-transparent bg-transparent px-3 text-sm font-medium text-muted-foreground transition-colors",
        "hover:text-foreground",
        "data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none",
      )}
    >
      {icon}
      {children}
    </TabsTrigger>
  );
}

/** GitHub-style numeric badge after a tab label. */
function Counter({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground group-data-[state=active]:bg-primary/15 group-data-[state=active]:text-primary">
      {children}
    </span>
  );
}

function PersonaPill({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-muted",
      )}
      aria-pressed={active}
    >
      {icon}
      {children}
    </button>
  );
}
