"use client";

import * as Diff from "diff";
import { useMemo } from "react";

import { cn } from "@/lib/utils";

interface DiffPanelProps {
  fromText: string;
  toText: string;
  fromLabel: string;
  toLabel: string;
}

/**
 * Renders a line-level diff between two plain-text blobs.
 *
 * This is a Phase-3 text-level diff built on top of the `diff` npm package.
 * Added lines render green, removed red, unchanged in muted color.
 */
export function DiffPanel({
  fromText,
  toText,
  fromLabel,
  toLabel,
}: DiffPanelProps) {
  const parts = useMemo(
    () => Diff.diffLines(fromText, toText),
    [fromText, toText],
  );

  const added = parts.reduce(
    (sum, p) => sum + (p.added ? (p.count ?? 0) : 0),
    0,
  );
  const removed = parts.reduce(
    (sum, p) => sum + (p.removed ? (p.count ?? 0) : 0),
    0,
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
        <div className="flex gap-2">
          <span>
            From: <span className="font-mono text-foreground">{fromLabel}</span>
          </span>
          <span>
            To: <span className="font-mono text-foreground">{toLabel}</span>
          </span>
        </div>
        <div className="flex gap-3">
          <span className="text-emerald-600">+{added}</span>
          <span className="text-rose-600">-{removed}</span>
        </div>
      </div>

      <pre className="max-h-[70vh] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
        {parts.map((part, i) => {
          const lines = part.value.split("\n");
          // diffLines appends a trailing empty split for trailing newlines.
          const trimmed =
            lines[lines.length - 1] === "" ? lines.slice(0, -1) : lines;
          return trimmed.map((line, j) => (
            <div
              key={`${i}-${j}`}
              className={cn(
                "whitespace-pre-wrap px-2",
                part.added &&
                  "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
                part.removed &&
                  "bg-rose-500/10 text-rose-900 dark:text-rose-200",
                !part.added && !part.removed && "text-muted-foreground",
              )}
            >
              <span className="mr-2 select-none">
                {part.added ? "+" : part.removed ? "-" : " "}
              </span>
              {line || "\u00A0"}
            </div>
          ));
        })}
      </pre>
    </div>
  );
}
