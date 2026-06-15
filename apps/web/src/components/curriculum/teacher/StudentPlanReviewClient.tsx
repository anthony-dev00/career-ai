"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";

import type { TeacherPlanDetail } from "@/lib/curriculum/types";
import type { GoalPlanTeacherComment } from "@thorneai/types/curriculum";
import { PlanReview } from "./PlanReview";
import { Button } from "@/components/ui/button";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classNestedBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface StudentPlanReviewClientProps {
  classId: string;
  className: string;
  studentId: string;
  reviewerId: string;
  selectedLessonId?: string;
}

export function StudentPlanReviewClient({
  classId,
  className,
  studentId,
  reviewerId,
  selectedLessonId,
}: StudentPlanReviewClientProps) {
  const [plans, setPlans] = React.useState<TeacherPlanDetail[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);
  const [selectedPlanKey, setSelectedPlanKey] = React.useState<string>("");
  const [savingSectionId, setSavingSectionId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadPlans() {
      setIsLoading(true);
      setLoadError(false);
      try {
        const url = new URL(
          `/api/curriculum/classes/${classId}/teacher/plans`,
          window.location.origin,
        );
        url.searchParams.set("studentId", studentId);
        const response = await fetch(url.toString(), { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Failed to load plans: ${response.status} ${response.statusText}`);
        }
        const json = (await response.json()) as { data: TeacherPlanDetail[] };
        const nextPlans = json.data ?? [];
        setLoadError(false);
        setPlans(nextPlans);

        if (nextPlans.length > 0) {
          const requested = selectedLessonId
            ? nextPlans.find((plan) => plan.lessonId === selectedLessonId)
            : null;
          setSelectedPlanKey(
            requested
              ? `${requested.studentId}:${requested.lessonId}`
              : `${nextPlans[0].studentId}:${nextPlans[0].lessonId}`,
          );
        }
      } catch (error) {
        if ((error as { name?: string } | undefined)?.name !== "AbortError") {
          toast.error("Unable to load student plan review");
          setLoadError(true);
        }
      } finally {
        setIsLoading(false);
      }
    }

    void loadPlans();
    return () => controller.abort();
  }, [classId, selectedLessonId, studentId]);

  const selectedPlan = React.useMemo(
    () =>
      plans.find(
        (plan) => `${plan.studentId}:${plan.lessonId}` === selectedPlanKey,
      ) ?? null,
    [plans, selectedPlanKey],
  );

  async function handleSaveComment(sectionId: string, comment: string) {
    if (!selectedPlan) {
      return;
    }

    setSavingSectionId(sectionId);
    try {
      const response = await fetch(
        `/api/curriculum/classes/${classId}/teacher/plans/${studentId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            lessonId: selectedPlan.lessonId,
            sectionId,
            comment,
          }),
        },
      );

      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "Unable to save feedback");
      }

      const json = (await response.json()) as {
        data: {
          goalPlanData: TeacherPlanDetail["goalPlanData"];
          updatedAt: string;
        };
      };

      setPlans((current) =>
        current.map((plan) =>
          plan.lessonId === selectedPlan.lessonId && plan.studentId === selectedPlan.studentId
            ? {
                ...plan,
                goalPlanData: json.data.goalPlanData,
                commentCount:
                  json.data.goalPlanData.teacherReview?.comments.filter(
                    (entry: GoalPlanTeacherComment) =>
                      entry.comment.trim().length > 0,
                  ).length ?? 0,
                lastUpdated: json.data.goalPlanData.lastUpdated || plan.lastUpdated,
              }
            : plan,
        ),
      );

      toast.success("Teacher feedback saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save feedback");
    } finally {
      setSavingSectionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={classNestedBreadcrumbs(classId, className, "Plan review")}
        title="Student plan review"
        description="Review goal plans and leave inline feedback for this student."
        secondaryActions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/curriculum/manage/classes/${classId}/plans`}>
                All plans
              </Link>
            </Button>
            {plans.length > 1 ? (
              <Select value={selectedPlanKey} onValueChange={setSelectedPlanKey}>
                <SelectTrigger className="w-full min-w-[220px] max-w-sm">
                  <SelectValue placeholder="Select a lesson plan" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem
                      key={`${plan.studentId}:${plan.lessonId}`}
                      value={`${plan.studentId}:${plan.lessonId}`}
                    >
                      {plan.lessonTitle} · {plan.templateType}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </>
        }
      />

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-sm">
          Loading student plan...
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-destructive shadow-sm">
          Unable to load student plan review. Please refresh and try again.
        </div>
      ) : !selectedPlan ? (
        <div className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-sm">
          No goal plan has been saved for this student yet.
        </div>
      ) : (
        <PlanReview
          key={selectedPlanKey}
          plan={selectedPlan.goalPlanData}
          studentName={selectedPlan.studentName}
          lessonTitle={selectedPlan.lessonTitle}
          reviewerId={reviewerId}
          onSaveComment={handleSaveComment}
          savingSectionId={savingSectionId}
        />
      )}
    </div>
  );
}
