"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileDown,
  Loader2,
  Plus,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { CurriculumDocEditorShell } from "@/components/curriculum/editor-page/CurriculumDocEditorShell";
import {
  SyncPreviewDialog,
  type SyncUpstreamSource,
} from "@/components/curriculum/editor/SyncPreviewDialog";

interface LessonData {
  id: string;
  title: string;
  objective: string | null;
  instructionContent: unknown[] | null;
  reflectionPrompt: string | null;
  vocabulary: string[];
  teksCode: string | null;
  teksObjective: string | null;
}

export type LessonContentSource = "class" | "org" | "master" | null;

interface LessonEditorClientProps {
  classId: string;
  classDisplayName: string;
  editScope: "class" | "org";
  contentSource: LessonContentSource;
  upstreamHasChanges: boolean;
  lesson: LessonData;
  returnPath: string;
}

export function LessonEditorClient({
  classId,
  classDisplayName,
  editScope,
  contentSource,
  upstreamHasChanges,
  lesson,
  returnPath,
}: LessonEditorClientProps) {
  const router = useRouter();

  // Lesson metadata. Plate body is owned by the shell.
  const [title, setTitle] = useState(lesson.title);
  const [objective, setObjective] = useState(lesson.objective ?? "");
  const [reflectionPrompt, setReflectionPrompt] = useState(
    lesson.reflectionPrompt ?? "",
  );
  const [vocabulary, setVocabulary] = useState<string[]>(lesson.vocabulary);
  const [newWord, setNewWord] = useState("");
  const [showVocabInput, setShowVocabInput] = useState(false);

  // Async action state for upstream sync / reset / pdf export.
  const [pdfExporting, setPdfExporting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Sync / reset preview state (kept from pre-migration LessonEditorClient).
  const [previewMode, setPreviewMode] =
    useState<"sync" | "reset" | null>(null);
  const [syncPreviewLoading, setSyncPreviewLoading] = useState(false);
  const [syncUpstreamPlate, setSyncUpstreamPlate] = useState<unknown[] | null>(
    null,
  );
  const [syncUpstreamSource, setSyncUpstreamSource] =
    useState<SyncUpstreamSource>(null);
  const [expectedUpstream, setExpectedUpstream] = useState<{
    docId: string;
    stateVectorB64: string;
  } | null>(null);

  // Track which Plate value the shell currently shows — needed because
  // the SyncPreviewDialog wants a "current" snapshot to diff against, and
  // a successful sync/reset has to push canonical Plate back into the
  // shell. The shell exposes both via setter + getter callbacks below.
  const [currentPlate, setCurrentPlate] = useState<unknown[]>(
    lesson.instructionContent ?? [],
  );
  // Bumped each time `currentPlate` is replaced wholesale by a sync /
  // reset response so the shell can force-remount its Plate editor and
  // pick up the new tree. We use a counter (not `JSON.stringify(...).length`)
  // because two distinct trees can share the same byte-length (especially
  // common after a reset that lands on the same upstream content).
  const editorRevisionRef = useRef(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const replaceCurrentPlate = useCallback((next: unknown[]) => {
    editorRevisionRef.current += 1;
    setEditorRevision(editorRevisionRef.current);
    setCurrentPlate(next);
  }, []);
  const [contentSourceState, setContentSourceState] =
    useState<LessonContentSource>(contentSource);
  const [upstreamStale, setUpstreamStale] = useState(upstreamHasChanges);

  const scopeQueryParam = `?scope=${editScope}`;

  const handleAddVocab = () => {
    const trimmed = newWord.trim();
    if (!trimmed || vocabulary.includes(trimmed)) return;
    setVocabulary((prev) => [...prev, trimmed]);
    setNewWord("");
    setShowVocabInput(false);
  };

  const handleRemoveVocab = (word: string) =>
    setVocabulary((prev) => prev.filter((w) => w !== word));

  const handleExportPdf = async () => {
    setPdfExporting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/export?format=pdf`,
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error ?? "PDF export failed");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition");
      const match = cd?.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "lesson-plan.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Lesson plan PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF export failed");
    } finally {
      setPdfExporting(false);
    }
  };

  const openPreview = async (mode: "sync" | "reset") => {
    setSyncPreviewLoading(true);
    setSyncUpstreamPlate(null);
    setSyncUpstreamSource(null);
    setExpectedUpstream(null);
    setPreviewMode(mode);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/sync${scopeQueryParam}`,
        { method: "GET" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error ?? "Unable to load upstream preview");
      }
      setSyncUpstreamPlate(
        Array.isArray(data?.upstreamPlate) ? data.upstreamPlate : null,
      );
      setSyncUpstreamSource((data?.source as SyncUpstreamSource) ?? null);
      if (
        typeof data?.upstreamDocId === "string" &&
        typeof data?.upstreamStateVector === "string"
      ) {
        setExpectedUpstream({
          docId: data.upstreamDocId,
          stateVectorB64: data.upstreamStateVector,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Preview failed");
      setPreviewMode(null);
    } finally {
      setSyncPreviewLoading(false);
    }
  };

  const handleApplySync = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/sync${scopeQueryParam}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            expectedUpstream ? { expectedUpstream } : {},
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && data?.error === "upstream_drifted") {
          toast.error(
            "Upstream changed since preview. Re-open and try again.",
          );
          setPreviewMode(null);
          return;
        }
        throw new Error(data?.error ?? "Sync failed");
      }
      if (data?.noop) {
        toast.message("Already up to date with upstream.");
      } else if (Array.isArray(data?.plate)) {
        replaceCurrentPlate(data.plate as unknown[]);
        setUpstreamStale(false);
      }
      setPreviewMode(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleApplyReset = async () => {
    setIsResetting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/reset${scopeQueryParam}`,
        { method: "POST" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error ?? "Reset failed");
      }
      const fallbackPlate = Array.isArray(data?.fallbackPlate)
        ? (data.fallbackPlate as unknown[])
        : [];
      replaceCurrentPlate(fallbackPlate);
      setContentSourceState(
        (data?.fallbackSource as LessonContentSource) ?? null,
      );
      setUpstreamStale(false);
      toast.success("Lesson reset to upstream.");
      setPreviewMode(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setIsResetting(false);
    }
  };

  const buildSavePayload = useCallback(
    (content: unknown[]) => ({
      title,
      objective: objective || undefined,
      instructionContent: content,
      reflectionPrompt: reflectionPrompt || undefined,
      vocabulary,
    }),
    [title, objective, reflectionPrompt, vocabulary],
  );

  const sourceLabel =
    contentSourceState === "class"
      ? "Class copy"
      : contentSourceState === "org"
        ? "Org copy"
        : contentSourceState === "master"
          ? "Master"
          : "Not yet generated";
  const sourceTone =
    contentSourceState === "class"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : contentSourceState === "org"
        ? "border-sky-200 bg-sky-50 text-sky-900"
        : "border-border bg-muted text-muted-foreground";

  const showUpstreamControls =
    (editScope === "class" && contentSourceState === "class") ||
    (editScope === "org" && contentSourceState === "org");

  const headerSlot = (
    <div className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${sourceTone}`}
        >
          {sourceLabel}
        </span>
        {upstreamStale && showUpstreamControls ? (
          <span
            className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 font-medium text-orange-900"
            title="Upstream has changed since you last synced."
          >
            Upstream updated — sync to refresh
          </span>
        ) : null}
        <span className="text-muted-foreground">
          {contentSourceState === "class"
            ? editScope === "class"
              ? "Editing a local class copy. Upstream changes won't appear unless you sync."
              : "This class has a local copy; org edits won't propagate unless the teacher syncs."
            : contentSourceState === "org"
              ? editScope === "org"
                ? "Editing the organization overlay. Classes without local copies will see these changes."
                : "Reading from the organization overlay. Your first edit forks a class copy."
              : contentSourceState === "master"
                ? "Reading from the master lesson. Your first edit forks a local copy."
                : "No lesson content has been generated yet."}
        </span>
        {lesson.teksCode ? (
          <span className="ml-auto font-mono text-muted-foreground">
            TEKS {lesson.teksCode}
          </span>
        ) : null}
      </div>

      {lesson.teksObjective ? (
        <p className="border-l-2 border-border pl-3 text-sm text-muted-foreground">
          <span className="font-medium">TEKS:</span> {lesson.teksObjective}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lesson-title">Title</Label>
          <Input
            id="lesson-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Lesson title"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lesson-objective">Objective</Label>
          <Input
            id="lesson-objective"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="What will students learn?"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="lesson-reflection">Reflection prompt</Label>
        <Textarea
          id="lesson-reflection"
          value={reflectionPrompt}
          onChange={(e) => setReflectionPrompt(e.target.value)}
          rows={2}
          className="resize-none"
        />
      </div>

      <div className="space-y-2">
        <Label>Vocabulary</Label>
        <div className="flex flex-wrap items-center gap-2">
          {vocabulary.map((word) => (
            <Badge
              key={word}
              variant="secondary"
              className="flex items-center gap-1 pr-1"
            >
              {word}
              <button
                onClick={() => handleRemoveVocab(word)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Remove ${word}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          {showVocabInput ? (
            <div className="flex items-center gap-1.5">
              <Input
                autoFocus
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddVocab();
                  }
                  if (e.key === "Escape") {
                    setShowVocabInput(false);
                    setNewWord("");
                  }
                }}
                placeholder="New term…"
                className="h-7 w-36 text-sm"
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                onClick={handleAddVocab}
                disabled={!newWord.trim()}
              >
                Add
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs"
              onClick={() => setShowVocabInput(true)}
            >
              <Plus className="h-3 w-3" /> Add term
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  const extraActions = (
    <>
      {showUpstreamControls ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openPreview("sync")}
            disabled={isSyncing || isResetting || syncPreviewLoading}
            className="gap-1.5"
            title={
              editScope === "org"
                ? "Preview and replace this organization overlay with the latest master content."
                : "Preview and replace current class content with the latest upstream version."
            }
          >
            {isSyncing ||
            (syncPreviewLoading && previewMode === "sync") ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Undo2 className="h-4 w-4" />
            )}
            Sync upstream
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openPreview("reset")}
            disabled={isResetting || isSyncing || syncPreviewLoading}
            className="gap-1.5"
            title={
              editScope === "org"
                ? "Preview and discard all organization-level edits."
                : "Preview and discard all class-level edits."
            }
          >
            {isResetting ||
            (syncPreviewLoading && previewMode === "reset") ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            Reset
          </Button>
        </>
      ) : null}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void handleExportPdf()}
        disabled={pdfExporting}
        className="gap-1.5"
      >
        {pdfExporting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FileDown className="h-4 w-4" />
        )}
        PDF
      </Button>
    </>
  );

  return (
    <>
      <CurriculumDocEditorShell
        // Force-remount when sync/reset replaces the Plate tree so the
        // editor's internal state picks up the new value. Uses a
        // monotonic counter — string-length collides on equal-byte
        // trees (e.g. a no-op reset that re-lands on the same upstream).
        key={editorRevision}
        target={{
          kind: editScope === "org" ? "org" : "class",
          classId,
          lessonId: lesson.id,
        }}
        metadata={{
          title: title || "Edit lesson",
          subtitle: classDisplayName,
          back: { label: "Back to class", href: returnPath },
        }}
        initialContent={currentPlate}
        aiEdit={{
          target: { kind: "class", classId, lessonId: lesson.id },
        }}
        headerSlot={headerSlot}
        extraActions={extraActions}
        buildSavePayload={buildSavePayload}
      />

      <SyncPreviewDialog
        open={previewMode !== null}
        onOpenChange={(open) => {
          if (!isSyncing && !isResetting && !open) setPreviewMode(null);
        }}
        mode={previewMode ?? "sync"}
        currentPlate={currentPlate}
        upstreamPlate={syncUpstreamPlate}
        upstreamSource={syncUpstreamSource}
        editScope={editScope}
        isLoadingPreview={syncPreviewLoading}
        isApplying={previewMode === "reset" ? isResetting : isSyncing}
        onApply={() =>
          void (previewMode === "reset"
            ? handleApplyReset()
            : handleApplySync())
        }
      />
    </>
  );
}
