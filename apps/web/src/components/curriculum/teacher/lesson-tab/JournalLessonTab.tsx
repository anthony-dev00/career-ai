"use client";

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { BatchViewStudentEntry, JournalTableRow } from "../types";
import { toBatchViewEntry } from "../utils";
import { fetchCurriculumLessons, fetchBatchWorkspace } from "../api";
import { TEACHER_QUERY_KEYS } from "../query-keys";
import { LessonSummaryCards } from "./LessonSummaryCards";
import { BatchStudentTable } from "./BatchStudentTable";
import { JournalDetailSheet } from "../journal-sheet/JournalDetailSheet";

interface JournalLessonTabProps {
  classId: string;
}

export function JournalLessonTab({ classId }: JournalLessonTabProps) {
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [sheetStudent, setSheetStudent] =
    useState<BatchViewStudentEntry | null>(null);

  const lessonsQuery = useQuery({
    queryKey: TEACHER_QUERY_KEYS.curriculumLessons(classId),
    queryFn: () => fetchCurriculumLessons(classId),
    staleTime: 30_000,
  });

  const batchQuery = useQuery({
    queryKey: TEACHER_QUERY_KEYS.batchWorkspace(classId, selectedLessonId!),
    queryFn: () => fetchBatchWorkspace(classId, selectedLessonId!),
    enabled: !!selectedLessonId,
    staleTime: 30_000,
  });

  const handleSelectLesson = useCallback((lessonId: string) => {
    setSelectedLessonId(lessonId);
    setSheetStudent(null);
  }, []);

  const lessons = lessonsQuery.data ?? [];
  const selectedLesson = lessons.find((l) => l.lessonId === selectedLessonId);
  const batchStudents = batchQuery.data?.students.map(toBatchViewEntry) ?? [];

  const sheetEntry: JournalTableRow | null =
    sheetStudent && selectedLesson
      ? {
          lessonId: selectedLesson.lessonId,
          lessonTitle:
            batchQuery.data?.lessonTitle ?? selectedLesson.lessonTitle,
          lessonOrder: selectedLesson.lessonOrder,
          status: sheetStudent.status,
          lastEdited: sheetStudent.lastEdited,
          wordCount: sheetStudent.wordCount,
          goalPlanData: sheetStudent.goalPlanData,
          journalContent: sheetStudent.journalContent,
        }
      : null;

  return (
    <div className="space-y-6">
      <div className="max-w-sm">
        {lessonsQuery.isLoading ? (
          <Skeleton className="h-10 w-full rounded-lg" />
        ) : (
          <Select
            value={selectedLessonId ?? undefined}
            onValueChange={handleSelectLesson}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a lesson..." />
            </SelectTrigger>
            <SelectContent>
              {lessons.map((lesson) => (
                <SelectItem key={lesson.lessonId} value={lesson.lessonId}>
                  {lesson.unitName} &middot; Wk {lesson.weekNumber} &middot;{" "}
                  {lesson.lessonTitle}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {lessonsQuery.isError && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Failed to load lessons.
          </p>
        </div>
      )}

      {batchQuery.isError && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Unable to load student workspaces. Please try again.
          </p>
        </div>
      )}

      {batchQuery.isLoading && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {batchQuery.isSuccess && (
        <>
          <LessonSummaryCards students={batchStudents} />
          <BatchStudentTable
            students={batchStudents}
            onSelectStudent={setSheetStudent}
          />
        </>
      )}

      {!selectedLessonId && !lessonsQuery.isLoading && !lessonsQuery.isError && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Select a lesson to view all student journals.
          </p>
        </div>
      )}

      <JournalDetailSheet
        open={sheetStudent !== null}
        onOpenChange={(open) => !open && setSheetStudent(null)}
        studentName={sheetStudent?.userName ?? ""}
        entry={sheetEntry}
      />
    </div>
  );
}
