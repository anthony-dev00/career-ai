"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorRef, useEditorSelector } from "platejs/react";
import {
  insertTableRow,
  insertTableColumn,
  deleteRow,
  deleteColumn,
  deleteTable,
} from "@platejs/table";
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Floating toolbar that appears below a table when the cursor is inside any
 * table cell. Provides row/column insert & delete controls.
 */
export function TableFloatingToolbar() {
  const editor = useEditorRef();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Detect whether the cursor is inside a table cell
  const isInTable = useEditorSelector((ed) => {
    if (!ed.selection) return false;
    const cell = ed.api.block({
      match: (n) => "type" in n && (n.type === "td" || n.type === "th"),
    });
    return !!cell;
  }, []);

  const updatePosition = useCallback(() => {
    if (!isInTable) {
      setPos(null);
      return;
    }

    const domSelection = window.getSelection();
    if (!domSelection || domSelection.rangeCount === 0) {
      setPos(null);
      return;
    }

    // Walk up DOM from the selection container to find <table>
    let node: Node | null = domSelection.getRangeAt(0).startContainer;
    while (node && (node as HTMLElement).nodeName !== "TABLE") {
      node = node.parentNode;
    }
    if (!node) {
      setPos(null);
      return;
    }

    const tableEl = node as HTMLElement;
    const rect = tableEl.getBoundingClientRect();
    const toolbarWidth = toolbarRef.current?.offsetWidth ?? 320;

    setPos({
      top: rect.bottom + window.scrollY + 8,
      left: Math.max(
        8,
        rect.left + window.scrollX + rect.width / 2 - toolbarWidth / 2,
      ),
    });
  }, [isInTable]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition]);

  // Re-position when selection changes (e.g. user moves between cells)
  useEffect(() => {
    const onSelectionChange = () => requestAnimationFrame(updatePosition);
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [updatePosition]);

  if (!isInTable || !pos) return null;

  return createPortal(
    <div
      ref={toolbarRef}
      className="absolute z-50 flex items-center gap-0.5 rounded-lg border border-border bg-popover px-1.5 py-1 shadow-lg animate-in fade-in-0 zoom-in-95 duration-100"
      style={{ top: pos.top, left: pos.left }}
      contentEditable={false}
      onMouseDown={(e) => e.preventDefault()}
    >
      {/* Row operations */}
      <Btn
        title="Insert row above"
        onClick={() => insertTableRow(editor, { before: true })}
      >
        <ArrowUp className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        title="Insert row below"
        onClick={() => insertTableRow(editor)}
      >
        <ArrowDown className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        title="Delete row"
        onClick={() => deleteRow(editor)}
        destructive
      >
        <X className="h-3.5 w-3.5" />
      </Btn>

      <div className="mx-1 h-5 w-px bg-border" />

      {/* Column operations */}
      <Btn
        title="Insert column left"
        onClick={() => insertTableColumn(editor, { before: true })}
      >
        <ArrowLeft className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        title="Insert column right"
        onClick={() => insertTableColumn(editor)}
      >
        <ArrowRight className="h-3.5 w-3.5" />
      </Btn>
      <Btn
        title="Delete column"
        onClick={() => deleteColumn(editor)}
        destructive
      >
        <X className="h-3.5 w-3.5" />
      </Btn>

      <div className="mx-1 h-5 w-px bg-border" />

      {/* Delete entire table */}
      <Btn
        title="Delete table"
        onClick={() => deleteTable(editor)}
        destructive
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Btn>
    </div>,
    document.body,
  );
}

function Btn({
  title,
  onClick,
  destructive,
  children,
}: {
  title: string;
  onClick: () => void;
  destructive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      className={cn(
        "flex items-center justify-center rounded p-1.5 transition-colors",
        destructive
          ? "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {children}
    </button>
  );
}
