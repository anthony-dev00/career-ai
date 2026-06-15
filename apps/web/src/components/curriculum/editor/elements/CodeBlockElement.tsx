"use client";

import { type PlateElementProps, PlateElement, useElement } from "platejs/react";
import type { TElement } from "platejs";
import { Badge } from "@/components/ui/badge";

/**
 * Renders a `code_block` element as a styled <pre><code> block.
 * Supports an optional `lang` property displayed as a badge.
 */
export function CodeBlockElement(props: PlateElementProps) {
  const element = useElement<TElement & { lang?: string | null }>();
  const lang = element.lang;

  return (
    <PlateElement
      as="div"
      className="group relative my-4 rounded-lg border border-border bg-zinc-950 text-zinc-50 shadow-sm"
      {...props}
    >
      {lang && (
        <div className="absolute right-3 top-2 z-10" contentEditable={false}>
          <Badge
            variant="secondary"
            className="bg-zinc-800 text-zinc-300 text-[10px] font-mono hover:bg-zinc-700"
          >
            {lang}
          </Badge>
        </div>
      )}
      <pre className="overflow-x-auto px-4 py-3 text-sm leading-relaxed">
        <code className="font-mono whitespace-pre-wrap break-words">
          {props.children}
        </code>
      </pre>
    </PlateElement>
  );
}
