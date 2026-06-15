"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, FileText, Folder, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TreeUnit } from "./types";

interface LessonTreePaneProps {
  tree: TreeUnit[];
  activeLessonId: string;
}

/**
 * VS-Code / GitHub-style file tree. Units expand to weeks; weeks list
 * lessons. The currently-open lesson is highlighted; siblings are one
 * click away.
 */
export function LessonTreePane({
  tree,
  activeLessonId,
}: LessonTreePaneProps) {
  return (
    <ScrollArea className="h-full">
      <div className="px-3 py-4 text-sm">
        <div className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Lessons
        </div>
        <div className="space-y-0.5">
          {tree.map((unit) => (
            <UnitGroup
              key={`u-${unit.order}`}
              unit={unit}
              activeLessonId={activeLessonId}
            />
          ))}
        </div>
      </div>
    </ScrollArea>
  );
}

function UnitGroup({
  unit,
  activeLessonId,
}: {
  unit: TreeUnit;
  activeLessonId: string;
}) {
  const containsActive = unit.weeks.some((w) =>
    w.lessons.some((l) => l.id === activeLessonId),
  );
  const [open, setOpen] = useState(containsActive || unit.order === 1);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-sm font-medium text-foreground hover:bg-muted"
      >
        <ChevronRight
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform",
            open && "rotate-90",
          )}
        />
        {open ? (
          <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
        ) : (
          <Folder className="h-3.5 w-3.5 text-amber-500" />
        )}
        <span className="font-mono text-xs text-muted-foreground">
          U{unit.order}
        </span>
        <span className="truncate">{unit.name}</span>
      </button>
      {open ? (
        <div className="ml-3 border-l border-border/60 pl-2">
          {unit.weeks.map((w) => (
            <div key={`w-${unit.order}-${w.weekNumber}`} className="mt-1">
              <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs font-medium text-muted-foreground">
                <span className="font-mono text-[11px]">W{w.weekNumber}</span>
                <span className="truncate">{w.title}</span>
              </div>
              <div className="space-y-0.5">
                {w.lessons.map((l) => {
                  const isActive = l.id === activeLessonId;
                  if (!l.docId) {
                    return (
                      <div
                        key={l.id}
                        className="flex items-center gap-1.5 rounded px-1.5 py-1 text-xs text-muted-foreground/70"
                        title="No doc backing yet"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span className="font-mono text-[11px]">
                          L{l.order}
                        </span>
                        <span className="truncate italic">{l.title}</span>
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={l.id}
                      href={`/admin/curriculum/docs/${l.docId}`}
                      className={cn(
                        "flex items-center gap-1.5 rounded px-1.5 py-1 text-sm transition-colors",
                        isActive
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-foreground hover:bg-muted",
                      )}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-mono text-[11px] opacity-60">
                        L{l.order}
                      </span>
                      <span className="truncate">{l.title}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
