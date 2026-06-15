"use client";

import * as React from "react";
import { TextInput, View, ScreenReaderContent } from "@instructure/ui";
import { Separator } from "@/components/ui/separator";
import { useLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import { GOAL_PLAN_TEMPLATES } from "@/lib/curriculum/constants";
import { instantiatePlan } from "@/lib/curriculum/plan-templates";
import type {
  GoalPlan,
  GoalPlanMilestone,
  GoalPlanTeacherComment,
} from "@thorneai/types/curriculum";
import { ActionItems } from "./ActionItems";
import { ExportButton } from "./ExportButton";
import { MilestoneTracker } from "./MilestoneTracker";
import { PlanSection } from "./PlanSection";
import { ProgressBadge } from "./ProgressBadge";
import { TemplateSelector } from "./TemplateSelector";
import type { ChecklistItem, GoalPlanBuilderProps } from "./types";
import {
  normalizeChecklistItems,
  normalizeGoalPlan,
  normalizeListItems,
  normalizeTimelineEntries,
} from "./utils";

function stripTeacherReviewFromCache(plan: ReturnType<typeof normalizeGoalPlan>) {
  if (!plan) {
    return null;
  }

  return {
    ...plan,
    teacherReview: undefined,
  };
}

export function GoalPlanBuilderInner({ classId, lessonId, templateType }: GoalPlanBuilderProps) {
  const { workspace, setGoalPlanData, isStorageHydrated } = useLessonWorkspace();
  const plan = React.useMemo(
    () => normalizeGoalPlan(workspace.goalPlanData),
    [workspace.goalPlanData],
  );
  const teacherComments = React.useMemo(
    () => plan?.teacherReview?.comments ?? [],
    [plan],
  );
  const latestCommentBySection = React.useMemo(() => {
    const map = new Map<string, GoalPlanTeacherComment>();
    for (const comment of teacherComments) {
      const existing = map.get(comment.sectionId);
      if (
        !existing ||
        new Date(comment.updatedAt).getTime() > new Date(existing.updatedAt).getTime()
      ) {
        map.set(comment.sectionId, comment);
      }
    }
    return map;
  }, [teacherComments]);

  // Local draft — updated immediately on every change so controlled inputs stay
  // responsive. setGoalPlanData (debounced 5s) only runs on draft changes, not
  // on every keystroke directly. Without this, workspace.goalPlanData doesn't
  // update until the debounce fires, causing all inputs to revert.
  const [draft, setDraft] = React.useState<GoalPlan | null>(null);
  const initialized = React.useRef(false);

  const [carryForwardLoaded, setCarryForwardLoaded] = React.useState(false);
  const [isChangingTemplate, setIsChangingTemplate] = React.useState(false);
  const [confirmingChange, setConfirmingChange] = React.useState(false);

  const handleChangeTemplate = React.useCallback(async () => {
    setConfirmingChange(false);
    // Cancel any pending debounced write so the old draft can't be re-flushed after reset
    setGoalPlanDataRef.current(null);
    // Nulling draft causes the localStorage effect cleanup to cancel its pending 250 ms timer,
    // preventing a race where removeItem runs but the timer fires after and restores the key.
    setDraft(null);
    setIsChangingTemplate(true);
    // Clear localStorage carry-forward cache so the old plan doesn't leak into future lessons
    const templateKey = (draft ?? plan)?.templateType;
    if (templateKey) {
      try { window.localStorage.removeItem(`thorne:goal-plan:${templateKey}`); } catch {}
    }
    // Persist the reset so a hard-refresh also lands on the selector
    try {
      await fetch(`/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalPlanData: null }),
      });
    } catch { /* non-critical — selector already visible */ }
  }, [classId, lessonId, draft, plan]);

  // Initialize draft from server data once hydrated.
  // Safe ordering: isStorageHydrated === !isLoading (see lesson-workspace-provider),
  // so when it flips both paths below see the already-settled server value. If plan
  // is null here the server genuinely has no record; carry-forward runs instead.
  React.useEffect(() => {
    if (!isStorageHydrated || initialized.current || !plan) return;
    setDraft(plan);
    initialized.current = true;
  }, [isStorageHydrated, plan]);

  // Keep a ref so the persist effect always calls the latest setGoalPlanData
  // without needing it as a dependency (avoids the suppressed-lint pattern).
  const setGoalPlanDataRef = React.useRef(setGoalPlanData);
  React.useLayoutEffect(() => { setGoalPlanDataRef.current = setGoalPlanData; }, [setGoalPlanData]);

  // Persist draft changes to the server (debounced via setGoalPlanData)
  React.useEffect(() => {
    if (!initialized.current || !draft) return;
    setGoalPlanDataRef.current(draft);
  }, [draft]);

  React.useEffect(() => {
    if (!isStorageHydrated || plan || carryForwardLoaded) return;

    try {
      const templatesToSearch = templateType
        ? GOAL_PLAN_TEMPLATES.filter((t) => t.templateType === templateType)
        : GOAL_PLAN_TEMPLATES;

      let found = false;
      for (const template of templatesToSearch) {
        const raw = window.localStorage.getItem(`thorne:goal-plan:${template.templateType}`);
        if (raw) {
          try {
            const previousPlan = stripTeacherReviewFromCache(
              normalizeGoalPlan(JSON.parse(raw)),
            );
            if (!previousPlan) {
              continue;
            }
            setDraft(previousPlan as GoalPlan);
            initialized.current = true;
            found = true;
            break;
          } catch {
            // Invalid JSON — skip
          }
        }
      }

      if (!found && templateType) {
        const pinnedTemplate = GOAL_PLAN_TEMPLATES.find((t) => t.templateType === templateType);
        if (pinnedTemplate) {
          const newPlan = instantiatePlan(pinnedTemplate);
          setDraft(newPlan as GoalPlan);
          initialized.current = true;
        }
      }
    } finally {
      setCarryForwardLoaded(true);
    }
  }, [isStorageHydrated, plan, carryForwardLoaded, templateType]);

  React.useEffect(() => {
    if (!draft || !isStorageHydrated) return;
    const timeoutId = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          `thorne:goal-plan:${draft.templateType}`,
          JSON.stringify(stripTeacherReviewFromCache(draft)),
        );
      } catch {
        // Ignore localStorage write failures so the widget remains usable.
      }
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [draft, isStorageHydrated]);

  if (!isStorageHydrated || (!plan && !carryForwardLoaded)) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <View as="div" height="2rem" width="12rem" background="secondary" borderRadius="medium" />
        <View as="div" height="1rem" width="18rem" background="secondary" borderRadius="medium" />
        <View as="div" height="8rem" width="100%" background="secondary" borderRadius="medium" />
      </div>
    );
  }

  if ((!plan && !draft) || isChangingTemplate) {
    return (
      <div className="rounded-xl border border-border bg-card text-card-foreground p-4 shadow-sm sm:p-6">
        <TemplateSelector
          templates={GOAL_PLAN_TEMPLATES}
          onSelect={(newPlan) => {
            setDraft(newPlan as GoalPlan);
            initialized.current = true;
            setIsChangingTemplate(false);
          }}
        />
      </div>
    );
  }

  const currentPlan = draft ?? plan!;
  const commentCount = teacherComments.filter(
    (comment: GoalPlanTeacherComment) => comment.comment.trim().length > 0,
  ).length;

  function getLatestCommentForSection(sectionId: string): GoalPlanTeacherComment | null {
    return latestCommentBySection.get(sectionId) ?? null;
  }

  function handleTitleChange(title: string) {
    setDraft({ ...currentPlan, title });
  }

  function handleSectionChange(sectionId: string, value: unknown) {
    setDraft({
      ...currentPlan,
      sections: currentPlan.sections.map((section) => {
        if (section.id !== sectionId) {
          return section;
        }

        switch (section.type) {
          case "text":
            return {
              ...section,
              value: typeof value === "string" ? value : "",
            };
          case "list":
            return {
              ...section,
              value: normalizeListItems(value),
            };
          case "timeline":
            return {
              ...section,
              value: normalizeTimelineEntries(value),
            };
          case "checklist":
            return {
              ...section,
              value: normalizeChecklistItems(value),
            };
          default:
            return section;
        }
      }),
    });
  }

  function handleMilestonesChange(milestones: GoalPlanMilestone[]) {
    setDraft({ ...currentPlan, milestones });
  }

  function handleActionItemsChange(items: ChecklistItem[]) {
    if (!checklistSection) {
      return;
    }

    setDraft({
      ...currentPlan,
      sections: currentPlan.sections.map((section) => {
        if (section.id !== checklistSection.id) {
          return section;
        }

        if (section.type !== "checklist") {
          return section;
        }

        return {
          ...section,
          value: items,
        };
      }),
    });
  }

  const checklistSection = currentPlan.sections.find((s) => s.type === "checklist");
  const actionItems = checklistSection
    ? normalizeChecklistItems(checklistSection.value)
    : [];

  const nonChecklistSections = currentPlan.sections.filter((s) => s.type !== "checklist");

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      {/* Header
          On mobile: title input goes full-width on its own row, actions wrap below.
          On sm+: original single-row layout restored with flex-wrap. */}
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-6">
        <div className="w-full sm:w-auto sm:flex-1">
          <TextInput
            renderLabel={<ScreenReaderContent>Plan title</ScreenReaderContent>}
            value={currentPlan.title}
            onChange={(_, v) => handleTitleChange(v)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {commentCount > 0 ? (
            <div className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              {commentCount} teacher comment{commentCount === 1 ? "" : "s"}
            </div>
          ) : null}
          <ProgressBadge plan={currentPlan} />
          <ExportButton plan={currentPlan} classId={classId} lessonId={lessonId} />
          {confirmingChange ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Discard plan?</span>
              <button
                type="button"
                onClick={handleChangeTemplate}
                className="font-medium text-destructive underline-offset-2 hover:underline"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmingChange(false)}
                className="underline-offset-2 hover:underline"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingChange(true)}
              className="text-xs text-muted-foreground underline-offset-2 hover:underline transition-colors"
            >
              Change template
            </button>
          )}
        </div>
      </div>

      {/* Content — tighter padding on mobile */}
      <div className="space-y-6 p-4 sm:p-6">
        {/* Sections (text, list, timeline) */}
        {nonChecklistSections.length > 0 && (
          <div className="space-y-6">
            {nonChecklistSections.map((section) => (
              <PlanSection
                key={section.id}
                section={section}
                onSectionChange={handleSectionChange}
                teacherComment={getLatestCommentForSection(section.id)}
              />
            ))}
          </div>
        )}

        {/* Milestones */}
        {currentPlan.milestones.length > 0 && nonChecklistSections.length > 0 && (
          <Separator />
        )}
        <MilestoneTracker milestones={currentPlan.milestones} onMilestonesChange={handleMilestonesChange} />

        {/* Action Items */}
        {checklistSection && (
          <>
            <Separator />
            <ActionItems items={actionItems} onItemsChange={handleActionItemsChange} />
          </>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border px-4 py-3 sm:px-6">
        <p className="text-xs text-muted-foreground">
          Last updated: {new Date(currentPlan.lastUpdated).toLocaleDateString()}
        </p>
      </div>
    </div>
  );
}
