"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  type PlateElementProps,
  PlateElement,
  useEditorReadOnly,
  useEditorRef,
} from "platejs/react";
import { Button as InstButton, Flex, Heading, Text, View } from "@instructure/ui";
import { ArrowRight, BookOpen, CheckCircle2, Clock } from "lucide-react";
import type { ActivityStepState } from "@thorneai/types/curriculum";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOptionalLessonWorkspace, LessonWorkspaceProvider } from "@/components/providers/lesson-workspace-provider";
import { useCurriculumLessonViewer } from "@/components/curriculum/editor/curriculum-lesson-viewer-context";
import { useLessonJournalScrollAnchor } from "@/components/curriculum/editor/journal-scroll-anchor";
import type { CarryForwardLesson } from "@/components/curriculum/widgets/LessonJournal";
import { StepTimer } from "@/components/curriculum/widgets/StepTimer";
import { WIDGET_ICONS, WIDGET_LABELS, LIVE_WIDGET_TYPES } from "./constants";
import { widgetDisplayName, readElementFields } from "./utils";
import { DeleteBlockButton } from "./DeleteBlockButton";
import { cn } from "@/lib/utils";
import { useAiEditContext } from "../ai-edit-context";
import { AiElementMenu } from "../ai-element-menu";

// ─── Lazy-loaded widgets (rendered inline inside activity steps) ────────────
const GoalPlanBuilder = dynamic(
  () => import("@/components/curriculum/widgets/GoalPlanBuilder").then((m) => ({ default: m.GoalPlanBuilder })),
  { loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);
const CareerSearchPanel = dynamic(
  () => import("@/components/curriculum/widgets/CareerSearchPanel").then((m) => ({ default: m.CareerSearchPanel })),
  { loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);
const BudgetBuilder = dynamic(
  () => import("@/components/curriculum/widgets/BudgetBuilder").then((m) => ({ default: m.BudgetBuilder })),
  { loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);
const PeerReviewPanel = dynamic(
  () => import("@/components/curriculum/widgets/PeerReviewPanel").then((m) => ({ default: m.PeerReviewPanel })),
  { loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);
const LessonJournalInner = dynamic(
  () =>
    import("@/components/curriculum/widgets/LessonJournal").then((m) => ({
      default: m.LessonJournalInner,
    })),
  { ssr: false, loading: () => <Skeleton className="h-[220px] w-full rounded-xl" /> },
);
const SelfAssessment = dynamic(
  () =>
    import("@/components/curriculum/widgets/SelfAssessment").then((m) => ({
      default: m.SelfAssessment,
    })),
  { ssr: false, loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);

/**
 * Walk an activity-step Plate node's children and extract every `<li>` text
 * as a Likert question, so the lesson author can write a normal bulleted list
 * and have it auto-promote to a real self-assessment with rating UI + saved
 * baseline. Authors retain control over phrasing; the scale defaults to
 * "Strongly disagree" → "Strongly agree" which fits the common
 * "I can ..." statement style.
 */
function buildAssessmentSchemaFromElement(
  element: Record<string, unknown>,
  stepKey: string,
  title: string,
): import("@/components/curriculum/widgets/assessmentTemplates").AssessmentSchema | null {
  const statements: string[] = [];
  const walk = (nodes: unknown[]) => {
    for (const n of nodes) {
      if (!n || typeof n !== "object") continue;
      const obj = n as Record<string, unknown>;
      if (obj.type === "li" && Array.isArray(obj.children)) {
        const text = (obj.children as unknown[])
          .map(function flat(c: unknown): string {
            if (!c || typeof c !== "object") return "";
            const co = c as Record<string, unknown>;
            if (typeof co.text === "string") return co.text;
            if (Array.isArray(co.children)) return (co.children as unknown[]).map(flat).join("");
            return "";
          })
          .join("")
          .trim();
        if (text.length > 0) statements.push(text);
      } else if (Array.isArray(obj.children)) {
        walk(obj.children as unknown[]);
      }
    }
  };
  walk((element.children as unknown[]) ?? []);
  if (statements.length === 0) return null;
  return {
    id: stepKey,
    title,
    questions: statements.map((label, i) => ({
      id: `${stepKey}-q${i + 1}`,
      type: "likert" as const,
      label,
      lowLabel: "Strongly disagree",
      highLabel: "Strongly agree",
      required: false,
    })),
  };
}

function JournalActivityEmbed({
  classId,
  activityPrompt,
  carryForwardLessons,
  readOnly,
  stepKey,
}: {
  classId: string;
  activityPrompt: string | null;
  carryForwardLessons: CarryForwardLesson[];
  readOnly: boolean;
  stepKey: string;
}) {
  const register = useLessonJournalScrollAnchor();
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el || !register) return;
    return register(el);
  }, [register]);

  return (
    <div
      ref={hostRef}
      contentEditable={false}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="isolate"
    >
      <LessonJournalInner
        classId={classId}
        activityPrompt={activityPrompt}
        carryForwardLessons={carryForwardLessons}
        readOnly={readOnly}
        embedded
        stepKey={stepKey}
      />
    </div>
  );
}

// All available widget types for the dropdown
const WIDGET_OPTIONS = Object.entries(WIDGET_LABELS);

/**
 * Renders a curriculum lesson "step" UI including header, optional editor controls,
 * step content, an optional widget area (timer, journal, goal-plan, etc.), and
 * an optional completion checkbox.
 *
 * The component derives display state from the provided Plate element, lesson viewer,
 * and optional workspace API; in editor mode it exposes inline controls to edit
 * step fields, while in student/teacher views it conditionally renders widget UIs
 * and teacher notes. Event propagation is blocked on interactive widget containers
 * to avoid interfering with the surrounding editor.
 *
 * @param props - PlateElementProps for the step node; should include the Plate element and any children content.
 * @returns The rendered step section element containing header, editable properties (editor mode), content, widget area, and completion tracking UI as applicable.
 */
export function ActivityStepElement(props: PlateElementProps) {
  const viewer = useCurriculumLessonViewer();
  const workspaceApi = useOptionalLessonWorkspace();
  const editor = useEditorRef();
  const { element } = props;
  const { stepNumber, title, duration, widgetType } = readElementFields(element);
  const stepKey = `plate-step-${stepNumber}`;
  /**
   * Position-based display number (1, 2, 3...) — falls back to authored stepNumber
   * if the viewer didn't provide a map (e.g. teacher editor view).
   */
  const displayStepNumber =
    viewer?.activityStepDisplayOrder?.[stepKey] ?? stepNumber;
  const stepTitle = title ?? `Step ${displayStepNumber}`;

  const WidgetIcon = widgetType ? WIDGET_ICONS[widgetType] ?? BookOpen : BookOpen;
  const widgetLabel = widgetType ? widgetDisplayName(widgetType) : null;

  // Editor mode: viewer is null when rendered inside CurriculumEditor (not LessonViewClient).
  // BUT we also need to suppress the inspector + delete button on the
  // read-only consolidated viewer, which also mounts without a viewer
  // context. `useEditorReadOnly()` reads the actual `readOnly` flag
  // passed to `<PlateContent />` so it's the authoritative signal.
  const readOnly = useEditorReadOnly();
  const isEditorMode = viewer === null && !workspaceApi;
  const showInspector = isEditorMode && !readOnly;

  /** Enrolled student lesson view — Canvas-like module chrome (not staff preview / editor). */
  const canvasStudentChrome =
    viewer != null &&
    !viewer.isTeacher &&
    viewer.isStudentPreview !== true;

  const getPersistedSteps = () =>
    (workspaceApi?.workspace.activitySteps as
      | Record<string, ActivityStepState>
      | null) ?? {};

  const persistedSteps = getPersistedSteps();
  const stepDone = persistedSteps[stepKey]?.completed === true;

  const canTrackCompletion =
    !!workspaceApi && viewer !== null && !viewer.isTeacher;

  const handleCheckedChange = (checked: boolean) => {
    if (!workspaceApi) return;
    const prev = getPersistedSteps();
    const prior = prev[stepKey] ?? { completed: false };
    workspaceApi.completeStep({
      ...prev,
      [stepKey]: {
        ...prior,
        completed: checked,
        completedAt: checked ? new Date().toISOString() : undefined,
      },
    });
  };

  // Update element properties in editor mode
  const updateField = (field: string, value: unknown) => {
    const path = editor.api.findPath(element);
    if (path) {
      editor.tf.setNodes({ [field]: value } as Record<string, unknown>, { at: path });
    }
  };

  const showComingSoon =
    !!widgetType &&
    !LIVE_WIDGET_TYPES.has(widgetType) &&
    widgetType !== "multiple-choice";

  // ── Lesson-tab "Launch" card ────────────────────────────────────────────────
  // When `renderActivitiesInline` is false on the viewer context (the Lesson tab),
  // activities show as a compact launch tile that flips the lesson into its
  // dedicated activity tab. The full widget tree is only mounted in that tab.
  if (
    canvasStudentChrome &&
    viewer?.renderActivitiesInline === false &&
    viewer.onLaunchActivity
  ) {
    const launchStepKey = stepKey;
    const onLaunch = viewer.onLaunchActivity;
    return (
      <PlateElement
        as="section"
        className="my-6 rounded-xl border border-[#C7DBEC] bg-[#EAF3FA] overflow-hidden"
        {...props}
      >
        <span id={`activity-step-${stepNumber}`} aria-hidden="true" />
        <div contentEditable={false}>
          <View as="div" padding="medium">
            <Flex alignItems="center" gap="medium">
              <Flex.Item>
                <div
                  aria-hidden
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: "#0056D2",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 14,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {displayStepNumber}
                </div>
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Heading level="h3" margin="0" as="h3">
                  {stepTitle}
                </Heading>
                <Flex gap="small" margin="x-small 0 0 0" wrap="wrap">
                  {widgetLabel && (
                    <Flex.Item>
                      <span
                        style={{
                          fontSize: 11,
                          color: "#374151",
                          background: "#fff",
                          border: "1px solid #C7DBEC",
                          borderRadius: 999,
                          padding: "2px 8px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <WidgetIcon className="h-3 w-3" aria-hidden />
                        {widgetLabel}
                      </span>
                    </Flex.Item>
                  )}
                  {duration != null && duration > 0 && (
                    <Flex.Item>
                      <span
                        style={{
                          fontSize: 11,
                          color: "#374151",
                          background: "#fff",
                          border: "1px solid #C7DBEC",
                          borderRadius: 999,
                          padding: "2px 8px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Clock className="h-3 w-3" aria-hidden />
                        {duration} min
                      </span>
                    </Flex.Item>
                  )}
                </Flex>
              </Flex.Item>
              <Flex.Item>
                <InstButton
                  color="primary"
                  onClick={() => onLaunch(launchStepKey)}
                >
                  Launch
                  <ArrowRight aria-hidden style={{ width: 14, height: 14, marginLeft: 4 }} />
                </InstButton>
              </Flex.Item>
            </Flex>
          </View>
        </div>
        {/* Body text is hidden from view but kept in the Plate tree so Slate's
            internal model stays consistent (we re-render this same node fully
            in the focused activity tab). */}
        <span className="sr-only">{props.children}</span>
      </PlateElement>
    );
  }

  // ── Compact multiple-choice card for enrolled students ───────────────────────
  if (canvasStudentChrome && widgetType === "multiple-choice") {
    const rawChildren = (element.children ?? []) as Array<{
      type: string;
      children?: Array<{ type: string; children?: Array<{ text?: string }> }>;
    }>;
    const question = rawChildren
      .filter((n) => n.type === "p")
      .map((n) =>
        (n.children ?? []).map((c) => (c as { text?: string }).text ?? "").join(""),
      )
      .join(" ")
      .trim();
    const ulNode = rawChildren.find((n) => n.type === "ul");
    const options: string[] = (ulNode?.children ?? []).map((li) => {
      // `li` often wraps content in `lic` (or similar) with nested text leaves, not a bare text leaf.
      const lic = (li.children ?? [])[0] as
        | { children?: Array<{ text?: string }> }
        | undefined;
      return (lic?.children ?? []).map((c) => (c as { text?: string }).text ?? "").join("").trim();
    });

    // Multiple-choice activity — flat to match the other activity types
    // (no bordered blue card). The number bubble + title row mirrors the
    // generic activity header so the visual rhythm is consistent across
    // every widget type.
    return (
      <PlateElement as="section" className="my-6 sm:my-8 overflow-hidden bg-transparent" {...props}>
        <span id={`activity-step-${stepNumber}`} aria-hidden="true" />
        <div contentEditable={false}>
          <Flex alignItems="center" gap="medium" margin="0 0 small 0">
            <Flex.Item>
              <div
                aria-hidden
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  background: "#0056D2",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 14,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {displayStepNumber}
              </div>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Heading level="h3" margin="0" as="h3">
                {stepTitle}
              </Heading>
            </Flex.Item>
          </Flex>
          {question && (
            <View as="div" margin="0 0 small 0">
              <Text size="medium" lineHeight="default">
                {question}
              </Text>
            </View>
          )}
          <View as="div" margin="medium 0 0 0">
            <Flex alignItems="center" gap="small" wrap="wrap">
              {options.map((opt, i) => (
                <Flex.Item key={i}>
                  <InstButton size="medium" color="secondary">
                    {opt}
                  </InstButton>
                </Flex.Item>
              ))}
              {options.length > 0 && (
                <Flex.Item shouldGrow>
                  <Flex justifyItems="end">
                    <InstButton size="medium" color="primary">
                      Check answer
                    </InstButton>
                  </Flex>
                </Flex.Item>
              )}
            </Flex>
          </View>
        </div>
        <span className="sr-only">{props.children}</span>
      </PlateElement>
    );
  }

  return (
    <PlateElement
      as="section"
      className={cn(
        "overflow-hidden",
        canvasStudentChrome
          ? "my-6 sm:my-8 border-0 bg-transparent text-foreground shadow-none"
          : "my-5 border-border bg-card text-card-foreground rounded-xl border shadow-sm",
      )}
      {...props}
    >
      <span id={`activity-step-${stepNumber}`} aria-hidden="true" />
      <div
        className={cn(
          "flex flex-wrap items-center gap-3 px-1 py-2 sm:py-3",
          canvasStudentChrome
            ? "border-0 bg-transparent text-[#2D3B45]"
            : "border-b border-border bg-muted/30 px-4 py-3 sm:px-5 sm:py-4",
        )}
      >
        <div
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            canvasStudentChrome
              ? "bg-[#0056D2] text-white"
              : "bg-primary text-primary-foreground",
          )}
          aria-hidden
        >
          {displayStepNumber}
        </div>
        <h3
          className={cn(
            "flex-1 min-w-[12rem] text-sm font-semibold m-0 sm:text-base",
            canvasStudentChrome ? "text-[#2D3B45]" : "text-foreground",
          )}
        >
          {stepTitle}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {showInspector ? (
            <ActivityStepAiMenu element={element} />
          ) : null}
          {duration != null && duration > 0 && (
            <Badge
              variant="outline"
              className={cn(
                "gap-1 text-[10px] font-normal",
                canvasStudentChrome &&
                  "border-[#C7CDD1] bg-white text-[#6B7280]",
              )}
            >
              <Clock className="h-3 w-3" aria-hidden />
              {duration} min
            </Badge>
          )}
          {widgetLabel && (
            <Badge
              variant="secondary"
              className={cn(
                "gap-1 text-[10px] font-normal",
                canvasStudentChrome &&
                  "border-[#C7CDD1] bg-white text-[#6B7280]",
              )}
            >
              <WidgetIcon className="h-3 w-3" aria-hidden />
              {widgetLabel}
            </Badge>
          )}
        </div>
      </div>

      {/* Editable properties bar (editor mode only).
       *
       * The whole bar plus every interactive child stops mouse and
       * keyboard events from bubbling to slate-react. Without this,
       * typing into the number/title inputs triggers the editor's
       * onDOMBeforeInput handler which tries to map the DOM point
       * back to a Slate path inside the input (where Slate has no
       * node), throwing "Cannot resolve a Slate point from DOM
       * point" and discarding the keypress.
       */}
      {showInspector && (
        <div
          className="flex flex-wrap items-center gap-3 border-b border-dashed border-primary/20 bg-primary/5 px-4 py-2.5"
          contentEditable={false}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseDownCapture={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyDownCapture={(e) => e.stopPropagation()}
          onBeforeInput={(e) => e.stopPropagation()}
          onInput={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Step</label>
            <Input
              type="number"
              min={1}
              value={stepNumber}
              onChange={(e) => updateField("stepNumber", Number(e.target.value) || 1)}
              className="h-7 w-14 text-xs px-1.5"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Title</label>
            <Input
              value={title ?? ""}
              onChange={(e) => updateField("title", e.target.value)}
              className="h-7 w-40 text-xs px-1.5"
              placeholder="Step title"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Min</label>
            <Input
              type="number"
              min={0}
              value={duration ?? 0}
              onChange={(e) =>
                updateField("duration", Number(e.target.value) || 0)
              }
              className="h-7 w-14 text-xs px-1.5"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Widget</label>
            <Select
              value={widgetType ?? "none"}
              onValueChange={(v) => updateField("widgetType", v === "none" ? undefined : v)}
            >
              <SelectTrigger className="h-7 w-36 text-xs">
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {WIDGET_OPTIONS.map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Quick-delete affordance — sits at the right edge of the
              inspector strip so the author can remove an activity in
              one click without reaching for the editor selection. */}
          <DeleteBlockButton editor={editor} element={element} label="activity step" />
        </div>
      )}

      <div
        className={cn(
          "text-sm text-foreground [&_p]:mb-3 [&_p:last-child]:mb-0",
          canvasStudentChrome
            ? "px-1 py-3 text-[1.02rem] leading-8 sm:text-[1.05rem]"
            : "px-4 py-4 sm:px-5 sm:py-5",
        )}
      >
        {props.children}
      </div>

      {widgetType && !isEditorMode && (
        <div
          className={cn(
            "space-y-4",
            // Match the flat student chrome — no extra side padding when the
            // outer activity-step card itself has none. Teacher view keeps its
            // boxed-card padding.
            canvasStudentChrome ? "px-1 pb-1" : "px-4 pb-4",
          )}
        >
          {widgetType === "timer" && duration != null && duration > 0 ? (
            <StepTimer
              durationMinutes={duration}
              stepLabel={stepTitle}
              className="border-border bg-muted/30"
            />
          ) : widgetType === "timer" ? (
            <p className="m-0 text-sm text-muted-foreground leading-relaxed">
              This step is marked as a timer but needs a positive duration in the
              lesson content.
            </p>
          ) : null}

          {widgetType === "journal" ? (
            viewer?.isTeacher ? (
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
                <p className="m-0 leading-relaxed">
                  Students complete this step in the{" "}
                  <span className="font-medium">Student Journal</span> embedded in
                  this activity (not shown in teacher view).
                </p>
              </div>
            ) : viewer == null ? (
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
                <p className="m-0 leading-relaxed">
                  Complete this step in the{" "}
                  <span className="font-medium">Student Journal</span> on the
                  lesson page.
                </p>
              </div>
            ) : viewer.isStudentPreview === true ? (
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
                <p className="m-0 leading-relaxed">
                  The <span className="font-medium">Student Journal</span> is
                  embedded here for enrolled students. Preview uses your staff
                  account, so journal saves are not available—exit preview or open
                  this lesson as an enrolled student to edit.
                </p>
              </div>
            ) : workspaceApi ? (
              // The activity-step body above already shows the per-step prompt
              // (e.g. "What surprised you most…"). Suppress the lesson-level
              // reflection prompt here so the student only sees one question.
              <JournalActivityEmbed
                classId={viewer.classId}
                activityPrompt={null}
                carryForwardLessons={viewer.lessonJournalCarryForwardLessons ?? []}
                readOnly={viewer.lessonJournalReadOnly === true}
                stepKey={stepKey}
              />
            ) : (
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
                <p className="m-0 mb-2 leading-relaxed">
                  Continue this step in your{" "}
                  <span className="font-medium">Student Journal</span> (below).
                </p>
                <Link
                  href="#lesson-journal"
                  className="inline-flex text-sm font-medium text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  Jump to Student Journal
                </Link>
              </div>
            )
          ) : null}

          {widgetType === "assessment" ? (
            viewer?.isTeacher ? (
              <WidgetTeacherNote note="Students see a real Likert rating UI built from the bullet list above (one question per <li>, 1–5 'Strongly disagree' ↔ 'Strongly agree')." />
            ) : viewer == null ? (
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
                <p className="m-0 leading-relaxed">
                  Open this lesson as an enrolled student to complete the
                  self-assessment.
                </p>
              </div>
            ) : (() => {
              const schema = buildAssessmentSchemaFromElement(
                element as Record<string, unknown>,
                stepKey,
                stepTitle,
              );
              if (!schema) {
                return (
                  <WidgetTeacherNote note="Add a bulleted list of statements above to generate self-assessment questions." />
                );
              }
              return (
                <div
                  contentEditable={false}
                  onMouseDown={(e) => e.stopPropagation()}
                  onMouseDownCapture={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                  onKeyDownCapture={(e) => e.stopPropagation()}
                  className="isolate"
                >
                  <SelfAssessment
                    schema={schema}
                    classId={viewer.classId}
                    onSubmit={() => {
                      if (canTrackCompletion) handleCheckedChange(true);
                    }}
                  />
                </div>
              );
            })()
          ) : null}

          {widgetType === "goal-plan" && viewer && !viewer.isTeacher ? (
            <div
              contentEditable={false}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onKeyDownCapture={(e) => e.stopPropagation()}
              className="isolate"
            >
              <GoalPlanBuilder
                classId={viewer.classId}
                lessonId={viewer.lessonId}
                localWorkspaceOnly={viewer.isStudentPreview === true}
              />
            </div>
          ) : widgetType === "goal-plan" ? (
            <WidgetTeacherNote note="Students build their goal plan in the Goal & Plan Builder widget here." />
          ) : null}

          {widgetType === "career-search" && viewer && !viewer.isTeacher ? (
            <div
              contentEditable={false}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onKeyDownCapture={(e) => e.stopPropagation()}
              className="isolate"
            >
              <LessonWorkspaceProvider classId={viewer.classId} lessonId={viewer.lessonId}>
                <CareerSearchPanel classId={viewer.classId} lessonId={viewer.lessonId} />
              </LessonWorkspaceProvider>
            </div>
          ) : widgetType === "career-search" ? (
            <WidgetTeacherNote note="Students explore careers in the Career Explorer widget here." />
          ) : null}

          {widgetType === "financial-calc" && viewer && !viewer.isTeacher ? (
            <div
              contentEditable={false}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onKeyDownCapture={(e) => e.stopPropagation()}
              className="isolate"
            >
              <BudgetBuilder
                classId={viewer.classId}
                lessonId={viewer.lessonId}
                localWorkspaceOnly={viewer.isStudentPreview === true}
              />
            </div>
          ) : widgetType === "financial-calc" ? (
            <WidgetTeacherNote note="Students build their budget in the Financial Calculator widget here." />
          ) : null}

          {widgetType === "peer-review" &&
          viewer &&
          !viewer.isTeacher &&
          viewer.isStudentPreview === true ? (
            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-foreground">
              <p className="m-0 leading-relaxed">
                Peer review pairs and submissions load here for{" "}
                <span className="font-medium">enrolled students</span>. Preview
                uses your teacher account, so assignments are not available in
                this mode.
              </p>
            </div>
          ) : widgetType === "peer-review" && viewer && !viewer.isTeacher ? (
            <div
              contentEditable={false}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onKeyDownCapture={(e) => e.stopPropagation()}
              className="isolate"
            >
              <PeerReviewPanel classId={viewer.classId} lessonId={viewer.lessonId} />
            </div>
          ) : widgetType === "peer-review" ? (
            <WidgetTeacherNote note="Students complete peer review assignments here after the teacher pairs the class." />
          ) : null}

          {showComingSoon ? (
            <div
              className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/40 px-4 py-3 text-sm text-muted-foreground leading-relaxed"
              role="status"
            >
              This activity will use the{" "}
              <span className="font-medium text-foreground">{widgetLabel}</span> —
              coming soon
            </div>
          ) : null}
        </div>
      )}

      {canTrackCompletion && (
        <div className="flex items-center justify-end gap-2 px-1 pt-3">
          {stepDone ? (
            <Text size="small" weight="bold" color="success">
              <CheckCircle2 className="inline-block h-4 w-4 mr-1 align-text-bottom" aria-hidden />
              Saved & completed
            </Text>
          ) : (
            <InstButton
              color="primary"
              onClick={() => handleCheckedChange(true)}
              renderIcon={<CheckCircle2 aria-hidden style={{ width: 14, height: 14 }} />}
            >
              Save
            </InstButton>
          )}
        </div>
      )}
    </PlateElement>
  );
}

// ─── Teacher-only note shown when a widget is active but the viewer is a teacher ──
function WidgetTeacherNote({ note }: { note: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-sm text-muted-foreground leading-relaxed">
      <p className="m-0">{note}</p>
    </div>
  );
}

// ─── Layer 2 AI menu ─────────────────────────────────────────────────────────
// Mount AiElementMenu when the editor has an ai-edit context. The
// menu opens with the full activity-step element as its payload and
// commits accepts via the class lesson PATCH endpoint with kind:
// AI_ELEMENT.
function ActivityStepAiMenu({
  element,
}: {
  element: Record<string, unknown>;
}) {
  const aiEdit = useAiEditContext();
  const editor = useEditorRef();
  if (!aiEdit) return null;

  // Stable identifier used for proposal-endpoint logging only.
  const logId =
    aiEdit.target.kind === "class"
      ? aiEdit.target.lessonId
      : aiEdit.target.kind === "master"
        ? aiEdit.target.lessonId
        : aiEdit.target.branchId;

  return (
    <AiElementMenu
      lessonId={logId}
      target={aiEdit.target}
      elementType="activity-step"
      element={element}
      currentPlate={editor.children as unknown[]}
      onAccepted={(next) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        editor.tf.setValue(next as any);
      }}
    />
  );
}
