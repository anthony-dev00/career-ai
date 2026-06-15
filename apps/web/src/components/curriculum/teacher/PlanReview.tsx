"use client";

import * as React from "react";
import type {
  GoalPlan,
  GoalPlanChecklistItem,
  GoalPlanSection,
  GoalPlanTeacherComment,
  GoalPlanTimelineEntry,
} from "@thorneai/types/curriculum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressBadge } from "@/components/curriculum/widgets/goal-plan-builder/ProgressBadge";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";

interface PlanReviewProps {
  plan: GoalPlan;
  studentName: string;
  lessonTitle: string;
  reviewerId: string;
  onSaveComment: (sectionId: string, comment: string) => Promise<void>;
  savingSectionId: string | null;
}

function getSectionComments(
  comments: GoalPlanTeacherComment[] | undefined,
  sectionId: string,
) {
  return (comments ?? [])
    .filter((comment) => comment.sectionId === sectionId)
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime(),
    );
}

function getReviewerComment(
  comments: GoalPlanTeacherComment[] | undefined,
  sectionId: string,
  reviewerId: string,
) {
  const matches = getSectionComments(comments, sectionId).filter(
    (comment) => comment.teacherId === reviewerId,
  );

  return matches[0] ?? null;
}

function formatUpdatedDate(value: string | undefined) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleDateString();
}

function renderSectionValue(section: GoalPlanSection) {
  if (section.type === "text") {
    return section.value.trim().length > 0 ? (
      <p className="whitespace-pre-wrap text-sm text-foreground">{section.value}</p>
    ) : (
      <p className="text-sm text-muted-foreground">No response yet.</p>
    );
  }

  if (section.type === "list") {
    if (section.value.length === 0) {
      return <p className="text-sm text-muted-foreground">No items added yet.</p>;
    }

    return (
      <ul className="space-y-2">
        {section.value.map((item) => (
          <li key={item.id} className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-foreground">
            {item.text || "Untitled item"}
          </li>
        ))}
      </ul>
    );
  }

  if (section.type === "timeline") {
    if (section.value.length === 0) {
      return <p className="text-sm text-muted-foreground">No milestones planned yet.</p>;
    }

    return (
      <ol className="space-y-3">
        {section.value.map((entry: GoalPlanTimelineEntry) => (
          <li key={entry.id} className="rounded-md border border-border bg-muted/30 px-3 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {entry.date || "No date"}
            </p>
            <p className="mt-1 text-sm text-foreground">
              {entry.description || "No description"}
            </p>
          </li>
        ))}
      </ol>
    );
  }

  if (section.value.length === 0) {
    return <p className="text-sm text-muted-foreground">No checklist items yet.</p>;
  }

  return (
    <ul className="space-y-2">
      {section.value.map((item: GoalPlanChecklistItem) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2"
        >
          <div>
            <p className="text-sm text-foreground">{item.text || "Untitled action item"}</p>
            {item.deadline ? (
              <p className="text-xs text-muted-foreground">Due {item.deadline}</p>
            ) : null}
          </div>
          <Badge variant={item.checked ? "success" : "secondary"}>
            {item.checked ? "Done" : "Open"}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function PlanReview({
  plan,
  studentName,
  lessonTitle,
  reviewerId,
  onSaveComment,
  savingSectionId,
}: PlanReviewProps) {
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [draftsDirty, setDraftsDirty] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setDrafts((current) =>
      Object.fromEntries(
        plan.sections.map((section) => {
          const reviewerComment = getReviewerComment(
            plan.teacherReview?.comments,
            section.id,
            reviewerId,
          );
          const nextDraft = reviewerComment?.comment ?? "";
          return [
            section.id,
            draftsDirty[section.id] ? (current[section.id] ?? nextDraft) : nextDraft,
          ];
        }),
      ),
    );
  }, [draftsDirty, plan, reviewerId]);

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-6">
        <div>
          <p className="text-sm text-muted-foreground">{studentName}</p>
          <h2 className="text-2xl font-semibold text-foreground">{plan.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{lessonTitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{plan.templateType}</Badge>
          <ProgressBadge plan={plan} />
          {formatUpdatedDate(plan.lastUpdated) ? (
            <Badge variant="outline">
              Updated {formatUpdatedDate(plan.lastUpdated)}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="space-y-6 p-6">
        {plan.sections.map((section, index) => {
          const sectionComments = getSectionComments(plan.teacherReview?.comments, section.id);
          const reviewerComment = getReviewerComment(
            plan.teacherReview?.comments,
            section.id,
            reviewerId,
          );

          return (
            <div key={section.id} className="space-y-3">
              <div>
                <p className="text-sm font-medium text-foreground">{section.label}</p>
              </div>
              {renderSectionValue(section)}

              <div className="rounded-lg border border-border bg-muted/20 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Teacher feedback
                  </p>
                  {reviewerComment ? (
                    <span className="text-xs text-muted-foreground">
                      Your latest update ·{" "}
                      {formatUpdatedDate(reviewerComment.updatedAt) ?? "Unknown"}
                    </span>
                  ) : null}
                </div>
                {sectionComments.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {sectionComments.map((comment) => (
                      <div
                        key={comment.id}
                        className="rounded-md border border-border bg-background px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-medium text-foreground">
                            {comment.teacherName}
                          </p>
                          <span className="text-xs text-muted-foreground">
                            {formatUpdatedDate(comment.updatedAt) ?? "Unknown"}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                          {comment.comment}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
                <Textarea
                  value={drafts[section.id] ?? ""}
                  onChange={(event) => {
                    setDrafts((current) => ({
                      ...current,
                      [section.id]: event.target.value,
                    }));
                    setDraftsDirty((current) => ({
                      ...current,
                      [section.id]: true,
                    }));
                  }}
                  className="mt-3 min-h-[96px]"
                  placeholder={`Add or update your feedback for ${section.label.toLowerCase()}...`}
                  aria-label={`Teacher feedback for ${section.label}`}
                />
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await onSaveComment(section.id, drafts[section.id] ?? "");
                      setDraftsDirty((current) => ({
                        ...current,
                        [section.id]: false,
                      }));
                    }}
                    disabled={savingSectionId === section.id}
                  >
                    {savingSectionId === section.id ? "Saving..." : "Save feedback"}
                  </Button>
                </div>
              </div>

              {index < plan.sections.length - 1 ? <Separator /> : null}
            </div>
          );
        })}

        {plan.milestones.length > 0 ? (
          <>
            <Separator />
            <div>
              <p className="text-sm font-medium text-foreground">Milestones</p>
              <div className="mt-3 space-y-2">
                {plan.milestones.map((milestone) => (
                  <div
                    key={milestone.id}
                    className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2"
                  >
                    <div>
                      <p className="text-sm text-foreground">{milestone.title}</p>
                      {milestone.dueDate ? (
                        <p className="text-xs text-muted-foreground">
                          Due {milestone.dueDate}
                        </p>
                      ) : null}
                    </div>
                    <Badge variant={milestone.completed ? "success" : "secondary"}>
                      {milestone.completed ? "Completed" : "In progress"}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
