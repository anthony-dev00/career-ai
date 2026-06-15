"use client";

import { type PlateLeafProps, PlateLeaf } from "platejs/react";
import { cn } from "@/lib/utils";

/**
 * Minimal renderer for the Plate `comment` mark. Highlights commented
 * spans in a subtle GitHub-PR-style yellow underline. Thread popover +
 * reply storage live in a follow-up — this commit only wires the leaf
 * so existing/future comment marks render correctly.
 */
export function CommentLeaf(props: PlateLeafProps) {
  return (
    <PlateLeaf
      {...props}
      className={cn(
        "rounded-sm border-b-2 border-amber-400/70 bg-amber-100/40 transition-colors hover:bg-amber-200/60",
        props.className,
      )}
    >
      {props.children}
    </PlateLeaf>
  );
}
