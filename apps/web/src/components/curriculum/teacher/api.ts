import type { TeacherStudentProgress } from "@thorneai/types/curriculum";
import type {
  ClassOption,
  RawClassItem,
  RawWorkspaceEntry,
  RawBatchWorkspaceResponse,
  CurriculumUnit,
  LessonOption,
} from "./types";
import { buildLessonOptions } from "./utils";

export async function fetchClasses(): Promise<ClassOption[]> {
  const res = await fetch("/api/curriculum/classes");
  if (!res.ok) throw new Error("Failed to fetch classes");
  const { data }: { data: RawClassItem[] } = await res.json();
  return data
    .filter((cls) => cls.curriculum !== null)
    .map((cls) => ({ id: cls.id, name: cls.name }));
}

export async function fetchStudentProgress(
  classId: string,
): Promise<TeacherStudentProgress[]> {
  const res = await fetch(
    `/api/curriculum/classes/${classId}/teacher/progress`,
  );
  if (!res.ok) throw new Error("Failed to fetch student progress");
  const { data }: { data: TeacherStudentProgress[] } = await res.json();
  return data;
}

export async function fetchStudentWorkspace(
  classId: string,
  userId: string,
): Promise<RawWorkspaceEntry[]> {
  const res = await fetch(
    `/api/curriculum/classes/${classId}/teacher/workspaces/${userId}?pageSize=100`,
  );
  if (!res.ok) throw new Error("Failed to fetch workspace");
  const { data }: { data: RawWorkspaceEntry[] } = await res.json();
  return data;
}

export async function fetchCurriculumLessons(
  classId: string,
): Promise<LessonOption[]> {
  const res = await fetch(
    `/api/curriculum/classes/${classId}/curriculum`,
  );
  if (!res.ok) throw new Error("Failed to fetch curriculum");
  const { data } = await res.json();
  return buildLessonOptions((data?.units ?? []) as CurriculumUnit[]);
}

export async function fetchBatchWorkspace(
  classId: string,
  lessonId: string,
): Promise<RawBatchWorkspaceResponse> {
  const res = await fetch(
    `/api/curriculum/classes/${classId}/teacher/workspaces?lessonId=${lessonId}`,
  );
  if (!res.ok) throw new Error("Failed to fetch batch workspaces");
  const { data }: { data: RawBatchWorkspaceResponse } = await res.json();
  return data;
}
