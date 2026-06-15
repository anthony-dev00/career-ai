"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ActivityStepState } from "@thorneai/types/curriculum";

/**
 * Renders persisted Plate journal JSON in read-only mode (dynamic `CurriculumViewer`).
 */
export function ReadOnlyJournalContent({ content }: { content: unknown }) {
  const [Viewer, setViewer] = useState<
    React.ComponentType<{ content: unknown[]; className?: string }> | null
  >(null);

  useEffect(() => {
    import("@/components/curriculum/editor/CurriculumViewer")
      .then((mod) => setViewer(() => mod.CurriculumViewer))
      .catch(() => setViewer(null));
  }, []);

  const nodes = Array.isArray(content) ? content : null;

  if (!nodes || nodes.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">No journal entry.</p>
    );
  }

  if (!Viewer) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading…
      </div>
    );
  }

  return (
    <div className="prose prose-sm max-w-none dark:prose-invert pointer-events-none select-text">
      <Viewer content={nodes} />
    </div>
  );
}

/**
 * Renders per-activity journal entries. Each activity has its own slot keyed
 * by `plate-step-N`, so teachers see one journal per activity instead of a
 * single merged blob.
 *
 * `stepDisplayOrder` (optional) maps `stepKey → 1-based position` and lets
 * the teacher see the same "Activity 1", "Activity 2" labels the student
 * sees in their tab bar. Without the map, video-reflection steps generated
 * with `stepNumber = 99+idx` would render as "Activity 99", "Activity 100"
 * which is nonsense to a teacher looking at the row.
 */
export function ReadOnlyActivityJournalsContent({
  data,
  stepDisplayOrder,
}: {
  data: unknown;
  stepDisplayOrder?: Record<string, number>;
}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No per-activity journal entries.
      </p>
    );
  }
  const entries = Object.entries(data as Record<string, unknown>).filter(
    ([, v]) => Array.isArray(v) && (v as unknown[]).length > 0,
  );
  if (entries.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No per-activity journal entries.
      </p>
    );
  }
  // Stable ordering: when we have a display-order map, sort by it so the
  // teacher sees journals in the same sequence as the student's tabs.
  // Unknown keys fall to the end, alphabetised for determinism.
  const sortedEntries = stepDisplayOrder
    ? [...entries].sort(([a], [b]) => {
        const oa = stepDisplayOrder[a] ?? Number.MAX_SAFE_INTEGER;
        const ob = stepDisplayOrder[b] ?? Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.localeCompare(b);
      })
    : entries;
  return (
    <div className="space-y-3">
      {sortedEntries.map(([stepKey, content]) => {
        // Prefer the display index from the lesson's tab ordering; fall
        // back to the raw stepNumber baked into the key.
        const displayIdx = stepDisplayOrder?.[stepKey];
        const fallbackStepNum =
          stepKey.match(/plate-step-(\d+)/)?.[1] ?? "?";
        const label =
          displayIdx != null
            ? `Activity ${displayIdx}`
            : `Activity ${fallbackStepNum}`;
        return (
          <div
            key={stepKey}
            className="rounded-md border border-border bg-white p-3"
          >
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {label}{" "}
              <span className="font-normal normal-case text-muted-foreground/70">
                ({stepKey})
              </span>
            </p>
            <ReadOnlyJournalContent content={content} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * Renders goal plan workspace JSON in a structured, read-only layout.
 */
export function ReadOnlyGoalPlanContent({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return (
      <p className="text-sm italic text-muted-foreground">No goal plan.</p>
    );
  }

  const plan = data as Record<string, unknown>;
  const title =
    typeof plan.title === "string" ? plan.title : "Untitled plan";
  const milestones = Array.isArray(plan.milestones) ? plan.milestones : [];
  const sections = Array.isArray(plan.sections) ? plan.sections : [];

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>

      {sections.length > 0 ? (
        <div className="space-y-3">
          {sections.map((sec: unknown, i: number) => {
            if (!sec || typeof sec !== "object") return null;
            const s = sec as Record<string, unknown>;
            return (
              <div key={i} className="space-y-1">
                {typeof s.label === "string" ? (
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {s.label}
                  </p>
                ) : null}
                {typeof s.value === "string" ? (
                  <p className="text-sm text-foreground">{s.value}</p>
                ) : null}
                {Array.isArray(s.value) ? (
                  <ul className="ml-4 list-disc space-y-0.5">
                    {(s.value as unknown[]).map((item, j) => (
                      <li key={j} className="text-sm text-foreground">
                        {String(item)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {milestones.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Milestones
          </p>
          <div className="space-y-1.5">
            {milestones.map((m: unknown, i: number) => {
              if (!m || typeof m !== "object") return null;
              const milestone = m as Record<string, unknown>;
              return (
                <div key={i} className="flex items-center gap-2">
                  <div
                    className={cn(
                      "h-4 w-4 shrink-0 rounded-full border-2",
                      milestone.completed
                        ? "border-emerald-500 bg-emerald-500"
                        : "border-muted-foreground/30 bg-transparent",
                    )}
                  />
                  <span
                    className={cn(
                      "text-sm",
                      milestone.completed
                        ? "text-muted-foreground line-through"
                        : "text-foreground",
                    )}
                  >
                    {typeof milestone.title === "string"
                      ? milestone.title
                      : "Untitled"}
                  </span>
                  {typeof milestone.dueDate === "string" ? (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {new Date(milestone.dueDate).toLocaleDateString()}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Renders assessment response JSON (nested records) in a read-only list.
 */
export function ReadOnlyAssessmentContent({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No assessment responses.
      </p>
    );
  }

  const responses = data as Record<string, Record<string, unknown>>;
  const assessmentIds = Object.keys(responses);

  if (assessmentIds.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">No responses.</p>
    );
  }

  return (
    <div className="space-y-4">
      {assessmentIds.map((assessmentId) => {
        const questions = responses[assessmentId];
        const entries = Object.entries(questions ?? {});
        return (
          <div key={assessmentId} className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Assessment
            </p>
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
              {entries.map(([qId, value]) => (
                <div key={qId} className="flex items-start gap-2 text-sm">
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {qId}
                  </span>
                  <span className="text-foreground">{String(value)}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Renders `activitySteps` workspace JSON (map of step id to completion state).
 */
export function ReadOnlyActivityStepsContent({ data }: { data: unknown }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No activity steps recorded.
      </p>
    );
  }

  const steps = data as Record<string, ActivityStepState>;
  const entries = Object.entries(steps);

  if (entries.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No activity steps recorded.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {entries.map(([stepId, state]) => (
        <li
          key={stepId}
          className="flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <span
            className={cn(
              "mt-0.5 h-3 w-3 shrink-0 rounded-full border-2",
              state.completed
                ? "border-emerald-500 bg-emerald-500"
                : "border-muted-foreground/40",
            )}
          />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs text-muted-foreground">{stepId}</p>
            <p className="text-foreground">
              {state.completed ? "Completed" : "Not completed"}
              {state.completedAt
                ? ` · ${new Date(state.completedAt).toLocaleString()}`
                : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

type CareerHistoryRow = {
  title?: string;
  medianSalary?: number | null;
  onetCode?: string | null;
  searchedAt?: string;
};

/**
 * Renders career search history entries (newest first) in a read-only list.
 */
export function ReadOnlyCareerHistoryContent({ data }: { data: unknown }) {
  if (!Array.isArray(data) || data.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No career searches recorded.
      </p>
    );
  }

  const rows = (data as CareerHistoryRow[])
    .filter((e) => e && typeof e === "object" && e.title)
    .sort((a, b) => {
      const ta = a.searchedAt ? new Date(a.searchedAt).getTime() : 0;
      const tb = b.searchedAt ? new Date(b.searchedAt).getTime() : 0;
      return tb - ta;
    });

  if (rows.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No career searches recorded.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {rows.map((row, i) => (
        <li
          key={`${row.title}-${i}`}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <p className="font-medium text-foreground">{row.title}</p>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {row.medianSalary != null ? (
              <span>Median: ${row.medianSalary.toLocaleString()}</span>
            ) : null}
            {row.onetCode ? <span>O*NET: {row.onetCode}</span> : null}
            {row.searchedAt ? (
              <span>{new Date(row.searchedAt).toLocaleString()}</span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
