"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classNestedBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import type {
  PaginationMeta,
  RawWorkspaceEntry,
} from "@/components/curriculum/teacher/types";
import {
  ReadOnlyActivityStepsContent,
  ReadOnlyAssessmentContent,
  ReadOnlyCareerHistoryContent,
  ReadOnlyGoalPlanContent,
  ReadOnlyJournalContent,
  ReadOnlyActivityJournalsContent,
} from "@/components/curriculum/teacher/teacher-workspace-readonly";

export type LessonMeta = {
  unitName: string;
  unitOrder: number;
  weekNumber: number;
  lessonTitle: string;
  lessonOrder: number;
};

type EnrichedEntry = RawWorkspaceEntry & { meta: LessonMeta };

type StudentWorkspaceViewerClientProps = {
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  lessonMeta: Record<string, LessonMeta>;
};

/**
 * Fetches all workspace pages for one student and renders lessons grouped by curriculum unit and week.
 */
export function StudentWorkspaceViewerClient({
  classId,
  className,
  studentId,
  studentName,
  lessonMeta,
}: StudentWorkspaceViewerClientProps) {
  const [entries, setEntries] = useState<RawWorkspaceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const collected: RawWorkspaceEntry[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await fetch(
          `/api/curriculum/classes/${classId}/teacher/workspaces/${studentId}?page=${page}&pageSize=100`,
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          setError(body.error ?? "Failed to load workspace");
          setEntries([]);
          return;
        }
        const json = (await res.json()) as {
          data: RawWorkspaceEntry[];
          pagination: PaginationMeta;
        };
        collected.push(...(json.data ?? []));
        totalPages = json.pagination?.totalPages ?? 1;
        page += 1;
      } while (page <= totalPages);
      setEntries(collected);
    } catch {
      setError("Failed to load workspace");
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [classId, studentId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const grouped = useMemo(() => {
    const enriched: EnrichedEntry[] = entries.map((e) => ({
      ...e,
      meta: lessonMeta[e.lessonId] ?? {
        unitName: "Curriculum",
        unitOrder: 9999,
        weekNumber: 0,
        lessonTitle: e.lessonTitle,
        lessonOrder: e.lessonOrder,
      },
    }));

    const byUnitKey = new Map<
      string,
      { unitOrder: number; unitName: string; rows: EnrichedEntry[] }
    >();

    for (const row of enriched) {
      const key = `${row.meta.unitOrder}::${row.meta.unitName}`;
      const cur = byUnitKey.get(key) ?? {
        unitOrder: row.meta.unitOrder,
        unitName: row.meta.unitName,
        rows: [],
      };
      cur.rows.push(row);
      byUnitKey.set(key, cur);
    }

    const units = Array.from(byUnitKey.values()).sort(
      (a, b) => a.unitOrder - b.unitOrder,
    );

    return units.map((u) => {
      const byWeek = new Map<number, EnrichedEntry[]>();
      for (const row of u.rows) {
        const w = row.meta.weekNumber;
        const list = byWeek.get(w) ?? [];
        list.push(row);
        byWeek.set(w, list);
      }
      const weeks = Array.from(byWeek.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([weekNumber, lessons]) => ({
          weekNumber,
          lessons: lessons.sort(
            (a, b) => a.meta.lessonOrder - b.meta.lessonOrder,
          ),
        }));
      return { unitName: u.unitName, unitOrder: u.unitOrder, weeks };
    });
  }, [entries, lessonMeta]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <StaffPageHeader
        breadcrumbs={classNestedBreadcrumbs(classId, className, studentName)}
        title="Student work"
        description={`Workspace and journals for ${studentName}.`}
        secondaryActions={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/curriculum/manage/classes/${classId}/students`}>
              Back to roster
            </Link>
          </Button>
        }
      />

      {loading && entries.length === 0 ? (
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading workspace…
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {!loading && !error && entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No lesson progress yet for this student.
        </p>
      ) : null}

      {grouped.length > 0 ? (
        <div className="space-y-6">
          {grouped.map((unit) => (
            <div key={`${unit.unitOrder}-${unit.unitName}`} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {unit.unitName}
                </h2>
                <Badge variant="secondary" className="text-xs">
                  Unit {unit.unitOrder}
                </Badge>
              </div>

              {unit.weeks.map((week) => (
                <div key={week.weekNumber} className="space-y-2 pl-0 sm:pl-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Week {week.weekNumber}
                  </p>

                  <Accordion type="multiple" className="space-y-2">
                    {week.lessons.map((lesson) => (
                      <AccordionItem
                        key={lesson.lessonId}
                        value={lesson.lessonId}
                        className="rounded-lg border border-border bg-white px-3 shadow-sm"
                      >
                        <AccordionTrigger className="py-3 text-left hover:no-underline">
                          <div className="flex flex-1 flex-col items-start gap-1 pr-2 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-sm font-medium text-foreground">
                              {lesson.meta.lessonTitle || lesson.lessonTitle}
                            </span>
                            <Badge variant="outline" className="text-xs">
                              {lesson.status}
                            </Badge>
                          </div>
                        </AccordionTrigger>
                        <AccordionContent className="space-y-6 border-t border-border pb-4 pt-4">
                          {lesson.workspace ? (
                            <>
                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Journal (lesson-level)
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyJournalContent
                                    content={lesson.workspace.journalContent}
                                  />
                                </div>
                              </section>

                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Per-activity journals
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyActivityJournalsContent
                                    data={lesson.workspace.activityJournals}
                                  />
                                </div>
                              </section>

                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Goal plan
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyGoalPlanContent
                                    data={lesson.workspace.goalPlanData}
                                  />
                                </div>
                              </section>

                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Assessments
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyAssessmentContent
                                    data={lesson.workspace.assessmentResponses}
                                  />
                                </div>
                              </section>

                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Activity steps
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyActivityStepsContent
                                    data={lesson.workspace.activitySteps}
                                  />
                                </div>
                              </section>

                              <section className="space-y-2">
                                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                  Career search history
                                </h3>
                                <div className="rounded-lg border border-border bg-muted/20 p-3">
                                  <ReadOnlyCareerHistoryContent
                                    data={lesson.workspace.careerSearchHistory}
                                  />
                                </div>
                              </section>

                              {lesson.workspace.financialPlanData ? (
                                <section className="space-y-2">
                                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                    Financial plan (raw)
                                  </h3>
                                  <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-muted/30 p-3 text-xs">
                                    {JSON.stringify(
                                      lesson.workspace.financialPlanData,
                                      null,
                                      2,
                                    )}
                                  </pre>
                                </section>
                              ) : null}
                            </>
                          ) : (
                            <p className="text-sm italic text-muted-foreground">
                              No workspace saved for this lesson.
                            </p>
                          )}
                        </AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}

    </div>
  );
}
