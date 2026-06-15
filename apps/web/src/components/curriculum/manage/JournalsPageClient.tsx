"use client";

import { useCallback, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { School } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { TEACHER_QUERY_KEYS } from "@/components/curriculum/teacher/query-keys";
import { fetchClasses, fetchStudentProgress } from "@/components/curriculum/teacher/api";
import { TeacherJournalViewer } from "@/components/curriculum/teacher/TeacherJournalViewer";

export function JournalsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const classId = searchParams.get("classId");

  const classesQuery = useQuery({
    queryKey: TEACHER_QUERY_KEYS.classes,
    queryFn: fetchClasses,
    staleTime: 30_000,
  });

  const studentsQuery = useQuery({
    queryKey: TEACHER_QUERY_KEYS.studentProgress(classId!),
    queryFn: () => fetchStudentProgress(classId!),
    enabled: !!classId,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (classesQuery.data && classesQuery.data.length > 0 && !classId) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("classId", classesQuery.data[0].id);
      router.replace(`?${params.toString()}`);
    }
  }, [classesQuery.data, classId, searchParams, router]);

  const handleClassChange = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("classId", id);
      router.replace(`?${params.toString()}`);
    },
    [router, searchParams],
  );

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Journals")}
        title="Student journals"
        description="View and review student journal entries for the selected class."
        secondaryActions={
          <div className="w-full min-w-[12rem] sm:w-64">
            {classesQuery.isLoading ? (
              <Skeleton className="h-10 w-full rounded-lg" />
            ) : (
              <Select
                value={classId ?? undefined}
                onValueChange={handleClassChange}
              >
                <SelectTrigger aria-label="Class">
                  <School className="mr-2 h-4 w-4 shrink-0" />
                  <SelectValue placeholder="Select a class…" />
                </SelectTrigger>
                <SelectContent>
                  {classesQuery.data?.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        }
      />

      {studentsQuery.isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {studentsQuery.isError && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Unable to load student data. Please try again.
          </p>
        </div>
      )}

      {studentsQuery.isSuccess && classId && (
        <TeacherJournalViewer
          classId={classId}
          students={studentsQuery.data}
        />
      )}

      {!classesQuery.isLoading &&
        classesQuery.data &&
        classesQuery.data.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-8 text-center">
            <School className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">
              No classes found. You need to be assigned to a class to view
              journals.
            </p>
          </div>
        )}
    </div>
  );
}
