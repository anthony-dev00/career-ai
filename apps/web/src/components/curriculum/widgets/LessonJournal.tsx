"use client";

import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Value } from "platejs";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, History } from "lucide-react";
import { Heading, Text, View } from "@instructure/ui";

import {
  LessonWorkspaceProvider,
  useLessonWorkspace,
} from "@/components/providers/lesson-workspace-provider";
import {
  createEmptyPlateValue,
  normalizePlateValue,
} from "@/components/curriculum/editor/plate-config";
import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";
import type { JournalPlateEditorProps } from "./JournalPlateEditor";

const JournalPlateEditor = dynamic<JournalPlateEditorProps>(
  () => import("./JournalPlateEditor"),
  {
    ssr: false,
    loading: () => (
      <View
        as="div"
        background="secondary"
        height="220px"
        width="100%"
        borderRadius="small"
      />
    ),
  },
);

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Utils
// ---------------------------------------------------------------------------

function normalizeJournalContent(raw: unknown): Value {
  // Delegates to the shared `normalizePlateValue` — handles the
  // legacy `[{ text: "" }]` shape that used to crash `slate-react`.
  return normalizePlateValue(raw as unknown[] | null | undefined) as Value;
}

function isSlateTextLeaf(node: unknown): boolean {
  return (
    typeof node === "object" &&
    node !== null &&
    "text" in node &&
    typeof (node as { text: unknown }).text === "string"
  );
}

/** Serialize sibling nodes: inline text runs stay concatenated; nested blocks get a word boundary. */
function slateChildrenToPlainText(children: unknown): string {
  if (!Array.isArray(children) || children.length === 0) return "";
  const allTextLeaves = children.every(isSlateTextLeaf);
  const sep = allTextLeaves ? "" : " ";
  return children.map(slateNodeToText).join(sep);
}

/** Top-level document value: always separate blocks so word count does not merge across paragraphs. */
function slateValueToPlainText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.map(slateNodeToText).join(" ");
}

function slateNodeToText(node: unknown): string {
  if (node === null || typeof node !== "object") return "";
  const o = node as Record<string, unknown>;
  if (typeof o.text === "string") return o.text;
  if (Array.isArray(o.children)) return slateChildrenToPlainText(o.children);
  return "";
}

function countWordsFromValue(value: Value): number {
  const text = slateValueToPlainText(value).trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

// ---------------------------------------------------------------------------
// Carry-forward (previous lesson journals)
// ---------------------------------------------------------------------------

export interface CarryForwardLesson {
  lessonId: string;
  title: string;
}

function PreviousLessonJournalPreview({
  classId,
  lessonId,
  enabled,
}: {
  classId: string;
  lessonId: string;
  enabled: boolean;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["lesson-workspace", classId, lessonId],
    queryFn: async () => {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`,
      );
      if (!res.ok) throw new Error("Failed to load journal");
      const json = (await res.json()) as { data: { journalContent: unknown } | null };
      return json.data;
    },
    enabled,
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <View
        as="div"
        background="secondary"
        height="96px"
        width="100%"
        borderRadius="small"
      />
    );
  }
  if (isError) {
    return (
      <Text size="x-small" color="secondary">
        Could not load this journal entry.
      </Text>
    );
  }

  const content = data?.journalContent;
  const blocks = Array.isArray(content) && content.length > 0 ? content : null;
  if (!blocks) {
    return (
      <Text size="x-small" color="secondary" fontStyle="italic">
        No journal entry for this lesson yet.
      </Text>
    );
  }

  return (
    <View
      as="div"
      background="secondary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="small"
    >
      <CurriculumViewer content={blocks as unknown[]} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Inner (requires LessonWorkspaceProvider)
// ---------------------------------------------------------------------------

export interface LessonJournalInnerProps {
  classId: string;
  activityPrompt?: string | null;
  carryForwardLessons?: CarryForwardLesson[];
  /** When true (e.g. lesson marked complete), journal is view-only and does not auto-save. */
  readOnly?: boolean;
  /** Inline activity step: tighter chrome; scroll anchor is assigned by the parent wrapper. */
  embedded?: boolean;
  /**
   * When provided, the journal reads/writes its OWN slot in
   * `workspace.activityJournals[stepKey]` so per-activity entries persist
   * separately. When omitted, the journal targets the lesson-level
   * `journalContent` blob (legacy / standalone Reflection tab).
   */
  stepKey?: string | null;
}

export function LessonJournalInner({
  classId,
  activityPrompt,
  carryForwardLessons = [],
  readOnly = false,
  embedded = false,
  stepKey = null,
}: LessonJournalInnerProps) {
  const { workspace, isLoading, isError, isSaving, saveJournal, saveActivityJournal } =
    useLessonWorkspace();
  const [ready, setReady] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [carryOpen, setCarryOpen] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const latestValueRef = useRef<Value>(createEmptyPlateValue() as Value);
  const localSerializedRef = useRef("");
  const serverSerializedRef = useRef("");
  const seededRef = useRef(false);

  // Pull the right slot: per-step entry when stepKey is provided, otherwise
  // the lesson-level `journalContent`. Each in-lesson activity gets its own
  // value so saves don't collide.
  const rawContent = useMemo(() => {
    if (stepKey) {
      const map = (workspace.activityJournals ?? {}) as Record<string, unknown>;
      return map[stepKey] ?? null;
    }
    return workspace.journalContent;
  }, [stepKey, workspace.activityJournals, workspace.journalContent]);

  const serverSnapshot = useMemo(
    () => normalizeJournalContent(rawContent),
    [rawContent],
  );

  useEffect(() => {
    if (isLoading) return;

    const normalized = normalizeJournalContent(rawContent);
    const serverJson = JSON.stringify(normalized);
    serverSerializedRef.current = serverJson;

    if (!seededRef.current) {
      seededRef.current = true;
      latestValueRef.current = normalized;
      localSerializedRef.current = serverJson;
      setDirty(false);
      setWordCount(countWordsFromValue(normalized));
      setReady(true);
      return;
    }

    setDirty(localSerializedRef.current !== serverSerializedRef.current);
  }, [isLoading, rawContent]);

  const handleDocumentChange = useCallback(
    (value: Value) => {
      if (readOnly) return;
      latestValueRef.current = value;
      const localJson = JSON.stringify(value);
      localSerializedRef.current = localJson;
      setDirty(localJson !== serverSerializedRef.current);
      setWordCount(countWordsFromValue(value));
      if (stepKey) {
        saveActivityJournal(stepKey, value);
      } else {
        saveJournal(value);
      }
    },
    [readOnly, saveJournal, saveActivityJournal, stepKey],
  );

  const showCarryForward = carryForwardLessons.length > 0;

  if (isError) {
    return (
      <View
        as="div"
        borderWidth="small"
        borderColor="danger"
        borderRadius="large"
        padding="small medium"
      >
        <Text size="small" color="danger">
          Your journal could not be loaded. Refresh the page and try again.
        </Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View
        as="div"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
        shadow="resting"
        padding="medium"
      >
        <View
          as="div"
          background="secondary"
          height="20px"
          width="66%"
          borderRadius="small"
          margin="0 0 small 0"
        />
        <View
          as="div"
          background="secondary"
          height="128px"
          width="100%"
          borderRadius="small"
        />
      </View>
    );
  }

  return (
    <View
      as="div"
      id={embedded ? undefined : "lesson-journal"}
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius={embedded ? "medium" : "large"}
      shadow="resting"
      overflowX="hidden"
      overflowY="hidden"
      className={cn(embedded ? undefined : "scroll-mt-24")}
    >
      <View
        as="div"
        borderWidth="0 0 small 0"
        borderColor="primary"
        padding="small medium"
        display="flex"
      >
        <div className="flex items-center gap-2 w-full">
          <BookOpen className="h-4 w-4 text-muted-foreground shrink-0" />
          <Text size="small" weight="bold">
            Student Journal
          </Text>
          <span className="ml-auto">
            <Text size="x-small" color="secondary">
              {readOnly
                ? "Read only"
                : isSaving
                  ? "Saving..."
                  : !dirty
                    ? "Saved"
                    : ""}
            </Text>
          </span>
        </div>
      </View>

      {activityPrompt?.trim() ? (
        <View
          as="div"
          background="secondary"
          borderWidth="0 0 small 0"
          borderColor="primary"
          padding="small medium"
        >
          <Heading level="h5" as="p">
            Activity
          </Heading>
          <View as="div" margin="xx-small 0 0 0">
            <Text size="small" lineHeight="default">
              <span style={{ whiteSpace: "pre-wrap" }}>{activityPrompt.trim()}</span>
            </Text>
          </View>
        </View>
      ) : null}

      <View
        as="div"
        borderWidth="0 0 small 0"
        borderColor="primary"
      >
        {readOnly ? (
          <View as="div" minHeight="120px" padding="small medium">
            <CurriculumViewer
              content={
                countWordsFromValue(serverSnapshot) === 0
                  ? []
                  : (serverSnapshot as unknown[])
              }
              className="[&_p]:mb-2"
            />
          </View>
        ) : (
          <JournalPlateEditor
            initialValue={serverSnapshot}
            onDocumentChange={handleDocumentChange}
            placeholder="Start writing your response here..."
          />
        )}
      </View>

      <View
        as="div"
        borderWidth="0 0 small 0"
        borderColor="primary"
        background="secondary"
        padding="x-small medium"
        display="flex"
      >
        <Text size="x-small" color="secondary">
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </Text>
      </View>

      {showCarryForward ? (
        <View as="div" padding="small medium" background="secondary">
          <div className="flex items-center gap-2 mb-2">
            <History className="h-3.5 w-3.5" />
            <Text size="x-small" weight="bold" color="secondary">
              Reference — previous lessons
            </Text>
          </div>
          {/* TODO: InstUI — Accordion (multi-open) does not map cleanly to ToggleDetails; keeping shadcn primitive. */}
          <Accordion
            type="multiple"
            className="w-full"
            value={carryOpen}
            onValueChange={(v) => setCarryOpen(v)}
          >
            {carryForwardLessons.map((l) => (
              <AccordionItem key={l.lessonId} value={l.lessonId} className="border-border">
                <AccordionTrigger className="py-3 text-sm font-medium text-foreground hover:no-underline">
                  {l.title}
                </AccordionTrigger>
                <AccordionContent className="pb-3">
                  <PreviousLessonJournalPreview
                    classId={classId}
                    lessonId={l.lessonId}
                    enabled={carryOpen.includes(l.lessonId)}
                  />
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Public export
// ---------------------------------------------------------------------------

export interface LessonJournalProps {
  classId: string;
  lessonId: string;
  /** Shown above the editor (e.g. activity instructions). */
  activityPrompt?: string | null;
  /** Earlier lessons in the same week — read-only journals for reference. */
  carryForwardLessons?: CarryForwardLesson[];
  /** Completed lessons: show journal as read-only (no edits or auto-save). */
  readOnly?: boolean;
}

export function LessonJournal({
  classId,
  lessonId,
  activityPrompt,
  carryForwardLessons,
  readOnly,
}: LessonJournalProps) {
  return (
    <LessonWorkspaceProvider
      key={`${classId}:${lessonId}`}
      classId={classId}
      lessonId={lessonId}
    >
      <LessonJournalInner
        classId={classId}
        activityPrompt={activityPrompt}
        carryForwardLessons={carryForwardLessons}
        readOnly={readOnly}
      />
    </LessonWorkspaceProvider>
  );
}
