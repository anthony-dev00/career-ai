"use client";

import * as React from "react";
import { GripVertical, AlertCircle, CheckCircle2, Pencil, TrendingUp, Briefcase } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Button, Pill, TextArea } from "@instructure/ui";
import { cn } from "@/lib/utils";
import { useLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import { AssessmentHistory } from "@/components/curriculum/widgets/AssessmentHistory";
import { CareerClusterMatch } from "@/components/curriculum/widgets/CareerClusterMatch";
export type { AssessmentResponses } from "./assessmentTemplates";
import type {
  AssessmentSchema,
  AssessmentResponses,
  AssessmentQuestion,
  LikertQuestion,
  MultipleChoiceQuestion,
  RankingQuestion,
  ShortAnswerQuestion,
} from "./assessmentTemplates";

// ─── Props ────────────────────────────────────────────────────────────────────

interface SelfAssessmentProps {
  schema: AssessmentSchema;
  /** classId + studentId required to show the History tab */
  classId?: string;
  studentId?: string;
  /** Called when the form is submitted with valid responses */
  onSubmit?: (responses: AssessmentResponses) => void;
}

// ─── Likert Scale Question ────────────────────────────────────────────────────

const LIKERT_VALUES = [1, 2, 3, 4, 5] as const;

// TODO: InstUI — Likert field uses custom-styled circular radio buttons
// (44px touch target, primary fill on selection, error border). InstUI's
// RadioInput renders a standard radio dot with no styling hooks, so a
// 1:1 swap would regress UX significantly. Revisit when design provides
// an InstUI-compatible Likert scale, or build a custom InstUI variant.
export function LikertField({
  question,
  value,
  onChange,
  error,
}: {
  question: LikertQuestion;
  value: number | null;
  onChange: (v: number) => void;
  error: boolean;
}) {
  return (
    <div className="space-y-3">
      <RadioGroup
        value={value != null ? String(value) : undefined}
        onValueChange={(v) => onChange(Number(v))}
        // On mobile each radio+label pair must hit 44px minimum touch target.
        // flex + gap-1 keeps the 5 items evenly distributed across full width.
        className="flex items-center gap-1 sm:gap-2"
      >
        {LIKERT_VALUES.map((n) => (
          <div key={n} className="flex flex-1 flex-col items-center gap-1.5">
            <RadioGroupItem
              value={String(n)}
              id={`${question.id}-${n}`}
              className={cn(
                // 44px min touch target on mobile, 36px on desktop
                "h-11 w-11 rounded-full border-2 transition-colors sm:h-9 sm:w-9",
                value === n
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:border-primary/50",
                error && value == null && "border-destructive/50",
              )}
            />
            <Label
              htmlFor={`${question.id}-${n}`}
              className="cursor-pointer text-sm font-semibold tabular-nums"
            >
              {n}
            </Label>
          </div>
        ))}
      </RadioGroup>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{question.lowLabel ?? "Strongly disagree"}</span>
        <span>{question.highLabel ?? "Strongly agree"}</span>
      </div>
    </div>
  );
}

// ─── Multiple Choice Question ─────────────────────────────────────────────────

// TODO: InstUI — MultipleChoice uses RadioGroupItem inside a styled label
// card (border highlight, primary fill on select, error border). InstUI's
// RadioInput doesn't expose the trigger element for the surrounding card
// pattern. Leaving on shadcn primitives until we design an InstUI variant.
export function MultipleChoiceField({
  question,
  value,
  onChange,
  error,
}: {
  question: MultipleChoiceQuestion;
  value: string | null;
  onChange: (v: string) => void;
  error: boolean;
}) {
  return (
    <RadioGroup
      value={value ?? undefined}
      onValueChange={onChange}
      className="grid gap-2 sm:grid-cols-2"
    >
      {question.options.map((option) => (
        <div key={option} className="flex items-center">
          <Label
            htmlFor={`${question.id}-${option}`}
            className={cn(
              // min-h ensures 44px touch target on mobile
              "flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
              value === option
                ? "border-primary bg-primary/5 font-medium text-primary"
                : "border-border bg-background hover:border-primary/30 hover:bg-muted/40",
              error && value == null && "border-destructive/40",
            )}
          >
            <RadioGroupItem
              value={option}
              id={`${question.id}-${option}`}
              className="shrink-0"
            />
            {option}
          </Label>
        </div>
      ))}
    </RadioGroup>
  );
}

// ─── Ranking Question ─────────────────────────────────────────────────────────

function RankingField({
  question,
  value,
  onChange,
}: {
  question: RankingQuestion;
  value: string[] | null;
  onChange: (v: string[]) => void;
}) {
  const items = value ?? question.options;

  const dragItem = React.useRef<number | null>(null);
  const dragOver = React.useRef<number | null>(null);

  function handleDragStart(index: number) {
    dragItem.current = index;
  }

  function handleDragEnter(index: number) {
    dragOver.current = index;
  }

  function handleDragEnd() {
    if (dragItem.current == null || dragOver.current == null) return;
    if (dragItem.current === dragOver.current) return;

    const reordered = [...items];
    const [moved] = reordered.splice(dragItem.current, 1);
    reordered.splice(dragOver.current, 0, moved);
    onChange(reordered);
    dragItem.current = null;
    dragOver.current = null;
  }

  // Touch-based reordering helpers
  const touchStartY = React.useRef<number>(0);
  const touchDragIdx = React.useRef<number | null>(null);
  const touchItemRef = React.useRef<HTMLLIElement | null>(null);

  function handleTouchStart(e: React.TouchEvent, index: number) {
    touchStartY.current = e.touches[0]?.clientY ?? 0;
    touchDragIdx.current = index;
    touchItemRef.current = e.currentTarget as HTMLLIElement;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchDragIdx.current == null || !touchItemRef.current) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    const delta = endY - touchStartY.current;
    // Compute row height dynamically from the dragged element
    const rowHeight = touchItemRef.current.clientHeight;
    const shift = Math.round(delta / rowHeight);
    if (shift === 0) {
      touchDragIdx.current = null;
      touchItemRef.current = null;
      return;
    }
    const from = touchDragIdx.current;
    const to = Math.max(0, Math.min(items.length - 1, from + shift));
    if (from !== to) {
      const reordered = [...items];
      const [moved] = reordered.splice(from, 1);
      reordered.splice(to, 0, moved);
      onChange(reordered);
    }
    touchDragIdx.current = null;
    touchItemRef.current = null;
  }

  function handleTouchCancel() {
    touchDragIdx.current = null;
    touchStartY.current = 0;
    touchItemRef.current = null;
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        Drag to reorder — top is most important
      </p>
      <ol className="space-y-2">
        {items.map((item, idx) => (
          <li
            key={item}
            draggable
            onDragStart={() => handleDragStart(idx)}
            onDragEnter={() => handleDragEnter(idx)}
            onDragEnd={handleDragEnd}
            onDragOver={(e) => e.preventDefault()}
            onTouchStart={(e) => handleTouchStart(e, idx)}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
            className={cn(
              // min-h-[44px] touch target; py-3 gives comfortable tap area
              "flex min-h-[44px] cursor-grab items-center gap-3 rounded-lg border border-border bg-background px-3 py-3 text-sm",
              "select-none transition-colors hover:border-primary/30 hover:bg-muted/30 active:cursor-grabbing",
            )}
          >
            <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Pill color="info">{String(idx + 1)}</Pill>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ─── Short Answer Question ────────────────────────────────────────────────────

function ShortAnswerField({
  question,
  value,
  onChange,
}: {
  question: ShortAnswerQuestion;
  value: string | null;
  onChange: (v: string) => void;
}) {
  return (
    <TextArea
      label={question.label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder={question.placeholder ?? "Type your answer…"}
      height="6rem"
      resize="none"
    />
  );
}

// ─── Question Wrapper ─────────────────────────────────────────────────────────

function QuestionCard({
  question,
  index,
  error,
  children,
}: {
  question: AssessmentQuestion;
  index: number;
  error: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-white p-4 shadow-sm transition-colors sm:p-5",
        error ? "border-destructive/40 bg-destructive/[0.02]" : "border-border",
      )}
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums">
          {index + 1}
        </span>
        <div className="flex-1 space-y-0.5">
          <p className="text-sm font-medium leading-snug text-foreground">
            {question.label}
          </p>
          {question.required && (
            <p className="text-xs text-muted-foreground">Required</p>
          )}
        </div>
      </div>
      {children}
      {error && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5" />
          Please answer this question before submitting.
        </p>
      )}
    </div>
  );
}

// ─── Post-submission Tab Bar ──────────────────────────────────────────────────

type PostSubmitTab = "results" | "history" | "career";

function PostSubmitTabs({
  active,
  onChange,
  hasInterestResponses,
  hasHistory,
}: {
  active: PostSubmitTab;
  onChange: (t: PostSubmitTab) => void;
  hasInterestResponses: boolean;
  hasHistory: boolean;
}) {
  const tabs: { id: PostSubmitTab; label: string; icon: React.ReactNode }[] = [
    {
      id: "results",
      label: "My Responses",
      icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    },
    ...(hasHistory
      ? [
          {
            id: "history" as PostSubmitTab,
            label: "Growth Over Time",
            icon: <TrendingUp className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(hasInterestResponses
      ? [
          {
            id: "career" as PostSubmitTab,
            label: "Career Matches",
            icon: <Briefcase className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];

  if (tabs.length === 1) return null;

  // TODO: InstUI — these are pill-style tabs with active-state highlight
  // and equal-width flex-1 layout; InstUI's Tabs component has a different
  // shape and Button doesn't expose the toggled-tab visual. Leaving as
  // native <button> until we adopt InstUI's Tabs.
  return (
    <div className="flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            // min-h-[44px] for touch; flex-1 so all tabs share equal width
            "flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:px-3",
            active === tab.id
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.icon}
          {/* Show labels on sm+ screens */}
          <span className="hidden sm:inline">{tab.label}</span>
          {/* Icon-only fallback on smaller screens */}
          <span className="sm:hidden" aria-hidden>
            {tab.label.split(" ")[0]}
          </span>
        </button>
      ))}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function SelfAssessment({
  schema,
  classId,
  studentId,
  onSubmit,
}: SelfAssessmentProps) {
  const { workspace, saveAssessment } = useLessonWorkspace();

  const persisted = workspace.assessmentResponses as AssessmentResponses | null;

  const [responses, setResponses] = React.useState<AssessmentResponses>(
    persisted ?? {},
  );
  const [errors, setErrors] = React.useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = React.useState<boolean>(
    persisted != null && Object.keys(persisted).length > 0,
  );
  const [activeTab, setActiveTab] = React.useState<PostSubmitTab>("results");

  function setResponse(id: string, value: AssessmentResponses[string]) {
    setResponses((prev) => ({ ...prev, [id]: value }));
    if (errors.has(id)) {
      setErrors((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function validate(): boolean {
    const missing = new Set<string>();
    for (const q of schema.questions) {
      if (!q.required) continue;
      const v = responses[q.id];
      if (v == null || v === "" || (Array.isArray(v) && v.length === 0)) {
        missing.add(q.id);
      }
    }
    setErrors(missing);
    return missing.size === 0;
  }

  function handleSubmit() {
    if (!validate()) return;
    saveAssessment(responses);
    setSubmitted(true);
    setActiveTab("results");
    onSubmit?.(responses);
  }

  function handleEdit() {
    setSubmitted(false);
    setErrors(new Set());
  }

  // Determine which tabs to show after submission
  const hasInterestResponses =
    submitted &&
    ("career_cluster" in responses || "enjoy_working_with" in responses);
  const hasHistory = submitted && !!classId && !!studentId;

  // ── Submitted view ────────────────────────────────────────────────────────
  if (submitted) {
    return (
      <div className="space-y-4">
        {/* Saved banner */}
        <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <p className="text-sm font-medium text-emerald-800">
              {schema.title} — responses saved
            </p>
          </div>
          <Button
            color="secondary"
            size="small"
            onClick={handleEdit}
            renderIcon={<Pencil className="h-3.5 w-3.5" />}
          >
            Edit answers
          </Button>
        </div>

        {/* Tab navigation */}
        <PostSubmitTabs
          active={activeTab}
          onChange={setActiveTab}
          hasInterestResponses={hasInterestResponses}
          hasHistory={hasHistory}
        />

        {/* Tab content */}
        {activeTab === "results" && (
          <div className="space-y-2">
            {schema.questions.map((q) => {
              const answer = responses[q.id];
              if (answer == null) return null;
              return (
                <div
                  key={q.id}
                  className="rounded-lg border border-border bg-muted/30 px-4 py-3"
                >
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    {q.label}
                  </p>
                  <p className="text-sm text-foreground">
                    {Array.isArray(answer)
                      ? answer.join(" → ")
                      : String(answer)}
                    {q.type === "likert" && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        / 5
                      </span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === "history" && classId && studentId && (
          <AssessmentHistory studentId={studentId} classId={classId} />
        )}

        {activeTab === "career" && (
          <CareerClusterMatch responses={responses} />
        )}
      </div>
    );
  }

  // ── Form ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-foreground">{schema.title}</h3>
        {schema.description && (
          <p className="text-sm text-muted-foreground">{schema.description}</p>
        )}
      </div>

      <div className="space-y-3">
        {schema.questions.map((question, idx) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={idx}
            error={errors.has(question.id)}
          >
            {question.type === "likert" && (
              <LikertField
                question={question as LikertQuestion}
                value={(responses[question.id] as number) ?? null}
                onChange={(v) => setResponse(question.id, v)}
                error={errors.has(question.id)}
              />
            )}
            {question.type === "multiple_choice" && (
              <MultipleChoiceField
                question={question as MultipleChoiceQuestion}
                value={(responses[question.id] as string) ?? null}
                onChange={(v) => setResponse(question.id, v)}
                error={errors.has(question.id)}
              />
            )}
            {question.type === "ranking" && (
              <RankingField
                question={question as RankingQuestion}
                value={(responses[question.id] as string[]) ?? null}
                onChange={(v) => setResponse(question.id, v)}
              />
            )}
            {question.type === "short_answer" && (
              <ShortAnswerField
                question={question as ShortAnswerQuestion}
                value={(responses[question.id] as string) ?? null}
                onChange={(v) => setResponse(question.id, v)}
              />
            )}
          </QuestionCard>
        ))}
      </div>

      {errors.size > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          Please answer all required questions above.
        </p>
      )}

      <div className="flex justify-end">
        <Button color="primary" onClick={handleSubmit}>
          Submit answers
        </Button>
      </div>
    </div>
  );
}