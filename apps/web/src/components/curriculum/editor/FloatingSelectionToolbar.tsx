"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorRef, useEditorSelector } from "platejs/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AiInlineToolbar } from "@/components/curriculum/editor/ai-inline-toolbar";
import { commitAiEdit } from "@/lib/curriculum/ai-edit-client";
import type { AiEditContextValue } from "@/components/curriculum/editor/ai-edit-context";

type AiEditConfig = AiEditContextValue;

/**
 * Stable logging identifier for this AI-edit context. Used for LLM
 * observability only — not load-bearing.
 */
function aiEditLogId(cfg: AiEditConfig): string {
  switch (cfg.target.kind) {
    case "class":
      return `class-lesson:${cfg.target.lessonId}`;
    case "master":
      return `master-lesson:${cfg.target.lessonId}`;
    case "branch":
      return `branch:${cfg.target.branchId}`;
  }
}

/**
 * Floating toolbar that appears above selected text in the PlateJS editor.
 * Shows inline formatting actions (bold, italic, underline, strikethrough,
 * inline code, link). When `aiEdit` is provided, also shows a Sparkles
 * button that opens the AI inline edit flow.
 */
export function FloatingSelectionToolbar({
  aiEdit,
}: {
  aiEdit?: AiEditConfig;
}) {
  const editor = useEditorRef();
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSelection, setAiSelection] = useState<{
    text: string;
    before: string;
    after: string;
  } | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Track whether the editor has a non-collapsed selection with content
  const hasSelection = useEditorSelector(
    (ed) => {
      const { selection } = ed;
      if (!selection) return false;
      // Check non-collapsed (range selection)
      const { anchor, focus } = selection;
      return (
        anchor.path.join(",") !== focus.path.join(",") ||
        anchor.offset !== focus.offset
      );
    },
    [],
  );

  const updatePosition = useCallback(() => {
    if (!hasSelection) {
      setPos(null);
      return;
    }

    const domSelection = window.getSelection();
    if (!domSelection || domSelection.rangeCount === 0 || domSelection.isCollapsed) {
      setPos(null);
      return;
    }

    const range = domSelection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0) {
      setPos(null);
      return;
    }

    // Position above the selection, centered horizontally
    const toolbarWidth = toolbarRef.current?.offsetWidth ?? 240;
    setPos({
      top: rect.top + window.scrollY - 44,
      left: rect.left + window.scrollX + rect.width / 2 - toolbarWidth / 2,
    });
  }, [hasSelection]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition]);

  // Also update on selection change events
  useEffect(() => {
    const onSelectionChange = () => {
      // Small delay to let the browser settle the selection
      requestAnimationFrame(updatePosition);
    };

    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [updatePosition]);

  // Read active marks
  const isBold = useEditorSelector((ed) => !!ed.api.marks()?.bold, []);
  const isItalic = useEditorSelector((ed) => !!ed.api.marks()?.italic, []);
  const isUnderline = useEditorSelector((ed) => !!ed.api.marks()?.underline, []);
  const isStrikethrough = useEditorSelector((ed) => !!ed.api.marks()?.strikethrough, []);
  const isCode = useEditorSelector((ed) => !!ed.api.marks()?.code, []);

  function toggleMark(mark: string) {
    editor.tf.toggleMark(mark);
    // Keep focus in editor
    editor.tf.focus();
  }

  function openAiEdit() {
    if (!aiEdit) return;
    const sel = editor.selection;
    if (!sel) return;
    const selectedText = editor.api.string(sel);
    if (!selectedText.trim()) return;

    // Cheap context: serialize the whole doc to plain text, find the
    // selected text, and take ~120 chars around it. Good enough signal
    // for the LLM without plumbing anchor/focus path walks.
    const full = editor.children
      .map((n: unknown) => extractText(n))
      .join("\n");
    const idx = full.indexOf(selectedText);
    const before = idx >= 0 ? full.slice(Math.max(0, idx - 120), idx) : "";
    const after =
      idx >= 0
        ? full.slice(idx + selectedText.length, idx + selectedText.length + 120)
        : "";

    setAiSelection({ text: selectedText, before, after });
    setAiOpen(true);
  }

  async function handleAiAccept(
    replacement: string,
    summary: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!aiEdit) return { ok: false, error: "ai_edit_not_configured" };
    const sel = editor.selection;
    if (!sel) return { ok: false, error: "selection_lost" };

    // Capture the pre-commit editor value so we can roll back if the
    // server rejects the edit. Plate / Slate children is a readonly
    // snapshot we can rehydrate with `editor.tf.setValue`. The type
    // cast is safe: Plate's own Value is a structural superset of
    // unknown[] (each element is guaranteed to be a TElement at
    // runtime, but we don't need that narrowing here).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const beforeValue = editor.children as any;

    // Apply the edit optimistically so the toolbar dismisses quickly
    // and the user sees their change. If the PATCH fails, we roll back.
    editor.tf.select(sel);
    editor.tf.delete();
    editor.tf.insertText(replacement);

    const result = await commitAiEdit({
      target: aiEdit.target,
      plate: editor.children as unknown[],
      kind: "AI_INLINE",
      summary,
    });

    if (!result.ok) {
      // Roll back to the pre-commit tree so client + server stay in sync.
      try {
        editor.tf.setValue(beforeValue);
      } catch {
        /* setValue not supported — fall back to reload hint via error */
      }
      return { ok: false, error: result.error };
    }

    // Server may have returned a canonical plate (e.g. validator
    // normalized whitespace). Sync the editor to it so subsequent edits
    // don't diverge.
    if (result.plate) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        editor.tf.setValue(result.plate as any);
      } catch {
        /* ignore — optimistic value is close enough */
      }
    }
    return { ok: true };
  }

  const aiModal =
    aiOpen && aiEdit && aiSelection ? (
      <AiInlineToolbar
        lessonId={aiEditLogId(aiEdit)}
        selectedText={aiSelection.text}
        contextBefore={aiSelection.before}
        contextAfter={aiSelection.after}
        gradeLevel={aiEdit.gradeLevel}
        onClose={() => {
          setAiOpen(false);
          setAiSelection(null);
        }}
        onAccept={handleAiAccept}
      />
    ) : null;

  if (!pos || !hasSelection) return aiModal;

  return (
    <>
      {aiModal}
      {createPortal(
    <div
      ref={toolbarRef}
      className="absolute z-50 flex items-center gap-0.5 rounded-lg border border-border bg-popover px-1 py-1 shadow-lg animate-in fade-in-0 zoom-in-95 duration-100"
      style={{ top: pos.top, left: pos.left }}
      contentEditable={false}
      onMouseDown={(e) => e.preventDefault()}
    >
      <ToolbarButton active={isBold} onClick={() => toggleMark("bold")} title="Bold (Ctrl+B)">
        <Bold className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton active={isItalic} onClick={() => toggleMark("italic")} title="Italic (Ctrl+I)">
        <Italic className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton active={isUnderline} onClick={() => toggleMark("underline")} title="Underline (Ctrl+U)">
        <Underline className="h-3.5 w-3.5" />
      </ToolbarButton>
      <ToolbarButton active={isStrikethrough} onClick={() => toggleMark("strikethrough")} title="Strikethrough">
        <Strikethrough className="h-3.5 w-3.5" />
      </ToolbarButton>
      <div className="mx-0.5 h-5 w-px bg-border" />
      <ToolbarButton active={isCode} onClick={() => toggleMark("code")} title="Inline Code">
        <Code className="h-3.5 w-3.5" />
      </ToolbarButton>
      {aiEdit ? (
        <>
          <div className="mx-0.5 h-5 w-px bg-border" />
          <ToolbarButton
            active={false}
            onClick={openAiEdit}
            title="AI edit selection"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </ToolbarButton>
        </>
      ) : null}
    </div>,
    document.body,
      )}
    </>
  );
}

function extractText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { text?: string; children?: unknown[] };
  if (typeof n.text === "string") return n.text;
  if (Array.isArray(n.children)) return n.children.map(extractText).join("");
  return "";
}

function ToolbarButton({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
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
        active
          ? "bg-accent text-accent-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {children}
    </button>
  );
}
