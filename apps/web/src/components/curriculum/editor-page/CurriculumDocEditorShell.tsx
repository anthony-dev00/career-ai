"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import type { Value } from "platejs";
import { toast } from "sonner";
import { playSuccess } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
  curriculumPlugins,
  normalizePlateValue,
  createEmptyPlateValue,
} from "@/components/curriculum/editor/plate-config";
import { FloatingSelectionToolbar } from "@/components/curriculum/editor/FloatingSelectionToolbar";
import { TableFloatingToolbar } from "@/components/curriculum/editor/TableFloatingToolbar";
import { AiEditProvider } from "@/components/curriculum/editor/ai-edit-context";
import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";
import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider";
import { EditorRibbon } from "./EditorRibbon";
import { saveDocContent } from "./api";
import type { CurriculumDocEditorShellProps } from "./types";

/**
 * MS-Word-feel curriculum editor shell:
 *   - Full-bleed (fixed inset) layout
 *   - Sticky two-row ribbon at top (file actions + formatting tools)
 *   - Scrolling editor body
 *   - Manual save (no autosave); undo/redo via Plate
 *   - Student preview tab swaps the body for <CurriculumViewer variant="student">
 *     reading the current in-memory Plate value
 *
 * Shared by:
 *   - admin master edit  (target.kind="master")
 *   - admin branch edit  (target.kind="branch")
 *   - teacher class edit (target.kind="class")
 *   - org admin edit     (target.kind="org")
 */
// NOTE: Live multi-peer Yjs collab is intentionally OFF for the pilot.
// Storage persistence is already CRDT-merged via `appendPlateUpdate`
// (server-side Y.Doc replay). Live peer sync requires a self-hosted
// signaling/Hocuspocus server; ship that and re-introduce the
// `collabRoomId` + `YjsPlugin` wiring in a follow-up.
export function CurriculumDocEditorShell({
  target,
  metadata,
  initialContent,
  aiEdit,
  headerSlot,
  extraActions,
  buildSavePayload,
}: CurriculumDocEditorShellProps) {
  const router = useRouter();

  // Plate editor instance — single source of truth for edit content.
  const editor = usePlateEditor({
    plugins: curriculumPlugins,
    value: normalizePlateValue(initialContent) as Value,
  });

  // Track the saved snapshot so dirty = current !== saved. Set after the
  // first mount because Plate normalizes the tree (assigns node IDs etc.)
  // which would otherwise make the very first onChange look "dirty".
  const savedSnapshotRef = useRef<string>("");
  // `isSavingRef` is the source of truth for "a save is in flight" and
  // guards against re-entrant saves (Cmd+S + button click + Cmd+S etc.).
  // We use a ref, not state, because two synchronous calls would both
  // pass a state-based guard before either commit batched. `isSaving`
  // state mirrors the ref but is only read for UI (spinner / disabled).
  const isSavingRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview">("edit");

  // Cached preview value — only refreshed when user switches into preview
  // mode. Avoids re-rendering the read-only viewer on every keystroke.
  const [previewValue, setPreviewValue] = useState<unknown[]>(
    () => normalizePlateValue(initialContent) as unknown[],
  );

  // Undo / redo state (Plate doesn't expose these as observable atoms;
  // we just probe on each onChange).
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const handleChange = useCallback(
    ({ value }: { value: unknown[] }) => {
      const next = JSON.stringify(value);
      // Seed snapshot on first emission (after Plate normalization).
      if (!savedSnapshotRef.current) {
        savedSnapshotRef.current = next;
        setIsDirty(false);
      } else {
        setIsDirty(next !== savedSnapshotRef.current);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const h = (editor as any).history;
      setCanUndo(Array.isArray(h?.undos) && h.undos.length > 0);
      setCanRedo(Array.isArray(h?.redos) && h.redos.length > 0);
    },
    [editor],
  );

  const handleSave = useCallback(async () => {
    // Re-entrancy guard via ref so two synchronous Cmd+S / click pairs
    // can't both pass before either setState commits.
    if (isSavingRef.current) return;
    isSavingRef.current = true;
    const value = editor.children as unknown[];
    setIsSaving(true);
    try {
      const res = await saveDocContent(target, value, {
        payloadOverride: buildSavePayload?.(value),
      });
      const canonical = Array.isArray(res.instructionContent)
        ? res.instructionContent
        : value;
      savedSnapshotRef.current = JSON.stringify(canonical);
      setIsDirty(false);
      playSuccess();
      toast.success("Saved");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }, [buildSavePayload, editor, router, target]);

  const handleDiscard = useCallback(() => {
    if (!isDirty) return;
    const ok = window.confirm(
      "Discard all unsaved changes? This cannot be undone.",
    );
    if (!ok) return;
    const parsed = JSON.parse(savedSnapshotRef.current) as unknown[];
    const fresh = (parsed.length > 0
      ? parsed
      : createEmptyPlateValue()) as Value;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (editor as any).tf.setValue(fresh);
    setIsDirty(false);
  }, [editor, isDirty]);

  // Seed saved snapshot from the editor's post-normalization children
  // on first mount, in case `onChange` doesn't fire automatically.
  useEffect(() => {
    if (!savedSnapshotRef.current) {
      savedSnapshotRef.current = JSON.stringify(editor.children);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Warn on tab close / nav with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // Cmd/Ctrl + S → Save
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleSave]);

  // When switching into preview, snapshot current value.
  const switchMode = useCallback(
    (next: "edit" | "preview") => {
      if (next === "preview") {
        setPreviewValue(structuredClone(editor.children as unknown[]));
      }
      setMode(next);
    },
    [editor],
  );

  const placeholderInitialAi = useMemo(() => aiEdit ?? null, [aiEdit]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background">
      <Plate editor={editor} onChange={handleChange}>
        <AiEditProvider value={placeholderInitialAi}>
          <EditorRibbon
            title={metadata.title}
            subtitle={metadata.subtitle ?? undefined}
            back={metadata.back}
            mode={mode}
            onModeChange={switchMode}
            isDirty={isDirty}
            isSaving={isSaving}
            canUndo={canUndo}
            canRedo={canRedo}
            onSave={handleSave}
            onDiscard={handleDiscard}
            extraActions={extraActions}
          />

          {/* Scrolling body */}
          <div className="flex-1 overflow-auto bg-muted/40">
            <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
              {headerSlot ? <div className="mb-6">{headerSlot}</div> : null}

              {mode === "edit" ? (
                <div className="rounded-lg border border-input bg-background shadow-sm">
                  <FloatingSelectionToolbar aiEdit={aiEdit} />
                  <TableFloatingToolbar />
                  <PlateContent
                    className={cn(
                      "min-h-[60vh] px-10 py-10 prose max-w-none focus:outline-none",
                      // MS-Word-ish typography
                      "[&_h1]:text-3xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3",
                      "[&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2",
                      "[&_h3]:text-xl  [&_h3]:font-medium [&_h3]:mt-4 [&_h3]:mb-2",
                      "[&_p]:leading-7 [&_p]:mb-3",
                    )}
                    placeholder="Start writing your lesson content…"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-input bg-background p-6 shadow-sm">
                  <CurriculumInstUIProvider>
                    <CurriculumViewer
                      content={previewValue}
                      variant="student"
                    />
                  </CurriculumInstUIProvider>
                </div>
              )}
            </div>
          </div>
        </AiEditProvider>
      </Plate>
    </div>
  );
}

export default CurriculumDocEditorShell;
