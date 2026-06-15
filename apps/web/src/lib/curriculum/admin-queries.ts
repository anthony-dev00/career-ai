import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

// ─── Types ──────────────────────────────────────────────────────

export interface VersionInfo {
  version: number;
  lessonCount: number;
  quizCount?: number;
  testCount?: number;
  createdAt: string | null;
  source: "database" | "filesystem";
}

export interface VersionLesson {
  id: string;
  /** Master CurriculumDoc id backing this lesson. `null` if the lesson
   *  has no doc yet (very fresh seed). Required to deep-link into the
   *  full-screen editor. */
  docId: string | null;
  unit: number;
  week: number;
  lesson: number;
  title: string;
  objective: string;
  teksCode: string;
  toolType: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  instructionContent: any[];
  wordCount: number;
}

export interface VersionQuizQuestionOption {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  textPlate: any[];
  correct: boolean;
}

export interface VersionQuizQuestion {
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  questionTextPlate: any[];
  options: VersionQuizQuestionOption[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  explanationPlate: any[] | null;
  order: number;
  teksCode: string | null;
  imageUrl: string | null;
  imageDescription: string | null;
}

export interface VersionQuiz {
  id: string;
  unit: number;
  week: number;
  title: string;
  version: number;
  isDefault: boolean;
  questionCount: number;
  questions: VersionQuizQuestion[];
}

export interface VersionTest extends VersionQuiz {
  passingScore: number;
  maxAttempts: number;
}

export interface VersionData {
  version: number;
  grade: number;
  source: string;
  lessons: VersionLesson[];
  quizzes: VersionQuiz[];
  tests: VersionTest[];
}

export interface QuizVersionInfo {
  id: string;
  version: number;
  isDefault: boolean;
  type: "quiz" | "test";
  title: string;
}

export interface CurriculumRow {
  slug: string;
  templateId: string | null;
  templateName: string;
  grade: number;
  version: number;
  lessonCount: number;
  totalExpected: number;
  quizCount: number;
  testCount: number;
  quizVersions: QuizVersionInfo[];
  source: "database";
  createdAt: string;
  archived: boolean;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
  isPublished: boolean;
}

export interface LessonGenerationRequest {
  slug: string;
  grade: number;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
  version?: number;
}

export interface AssessmentGenerationRequest {
  slug: string;
  grade: number;
  version: number;
  type: "quiz" | "test";
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
}

// ─── Query Keys ─────────────────────────────────────────────────

export const curriculumKeys = {
  all: ["curriculum"] as const,
  table: (slug: string | null, grade: number | null) =>
    [...curriculumKeys.all, "table", slug, grade] as const,
  versions: (slug: string, grade: number) =>
    [...curriculumKeys.all, "versions", slug, grade] as const,
  versionLessons: (slug: string, grade: number, version: number) =>
    [...curriculumKeys.all, "lessons", slug, grade, version] as const,
};

// ─── Table Fetcher ──────────────────────────────────────────────

async function fetchAllCurriculumRows(
  slug: string | null,
  grade: number | null,
): Promise<CurriculumRow[]> {
  const params = new URLSearchParams();
  if (slug) params.set("slug", slug);
  if (grade != null) params.set("grade", String(grade));
  const res = await fetch(`/api/admin/curriculum/all?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch curriculum data");
  const data = (await res.json()) as { rows: CurriculumRow[] };
  return data.rows;
}

export async function requestLessonGeneration({
  slug,
  grade,
  familySlug,
  daysPerWeek,
  iddMode,
  version,
}: LessonGenerationRequest): Promise<{
  workflowId: string;
  runId: string;
}> {
  const res = await fetch("/api/admin/curriculum/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateSlug: slug,
      grade,
      familySlug,
      daysPerWeek,
      iddMode,
      version,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    workflowId?: string;
    runId?: string;
    error?: string;
  };

  if (!res.ok || !data.workflowId || !data.runId) {
    throw new Error(
      data.error ?? `Could not start lesson creation (HTTP ${res.status})`,
    );
  }

  return {
    workflowId: data.workflowId,
    runId: data.runId,
  };
}

export async function requestAssessmentGeneration({
  slug,
  grade,
  version,
  type,
  familySlug,
  daysPerWeek,
  iddMode,
}: AssessmentGenerationRequest): Promise<{
  type?: string;
  triggered?: number;
  failed?: number;
  totalGroups?: number;
  error?: string;
}> {
  const res = await fetch("/api/admin/curriculum/generate/quiz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateSlug: slug,
      grade,
      version,
      type,
      familySlug,
      daysPerWeek,
      iddMode,
    }),
  });
  const data = (await res.json()) as {
    type?: string;
    triggered?: number;
    failed?: number;
    totalGroups?: number;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error ?? `Could not start ${type} creation (HTTP ${res.status})`,
    );
  }

  return data;
}

// ─── Fetchers ───────────────────────────────────────────────────

// ─── Hooks ──────────────────────────────────────────────────────

/** Fetch all curriculum rows for the table view. */
export function useAllCurriculumRows(
  slug: string | null,
  grade: number | null,
) {
  return useQuery({
    queryKey: curriculumKeys.table(slug, grade),
    queryFn: () => fetchAllCurriculumRows(slug, grade),
  });
}

/** Seed a filesystem version to the database. */
export function useSeedVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      slug,
      grade,
      version,
    }: {
      slug: string;
      grade: number;
      version: number;
    }) => {
      const res = await fetch("/api/admin/curriculum/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, grade, version }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Seed failed");
      return data.message ?? "Seeded successfully";
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.versions(variables.slug, variables.grade),
      });
    },
  });
}

/** Trigger quiz or test generation. */
export function useGenerateQuizzes() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: requestAssessmentGeneration,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.versions(variables.slug, variables.grade),
      });
    },
  });
}

/** Archive or unarchive quizzes/tests. */
export function useArchiveQuizzes() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      slug,
      action,
    }: {
      slug: string;
      grade: number;
      action: "archive" | "unarchive";
    }) => {
      const res = await fetch("/api/admin/curriculum/quiz/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, action }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Archive failed");
      return data.message ?? "Done";
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.versions(variables.slug, variables.grade),
      });
    },
  });
}

/** Set a quiz/test version as the default. */
export function useSetDefaultQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      quizId,
      type,
    }: {
      quizId: string;
      type: "quiz" | "test";
      slug: string;
      grade: number;
      version: number;
    }) => {
      const res = await fetch("/api/admin/curriculum/quiz/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setDefault", quizId, type }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to set default");
      return data.message ?? "Done";
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.all,
      });
    },
  });
}

/** Delete a stale (non-default) quiz/test version + its local file. */
export function useDeleteQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      quizId,
      type,
      slug,
      grade,
      curriculumVersion,
    }: {
      quizId: string;
      type: "quiz" | "test";
      slug: string;
      grade: number;
      curriculumVersion: number;
    }) => {
      const res = await fetch("/api/admin/curriculum/quiz/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          quizId,
          type,
          slug,
          grade,
          curriculumVersion,
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to delete");
      return data.message ?? "Deleted";
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.all,
      });
    },
  });
}

/** Toggle isPublished on a CurriculumTemplate. */
export function usePublishTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      templateId,
      isPublished,
    }: {
      templateId: string;
      isPublished: boolean;
    }) => {
      const res = await fetch(
        `/api/admin/curriculum/templates/${templateId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublished }),
        },
      );
      const data = (await res.json()) as {
        data?: { id: string; slug: string; isPublished: boolean };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to update");
      return data.data!;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: curriculumKeys.all,
      });
    },
  });
}

/** Download syllabus PDF for a template + grade. */
export function useDownloadSyllabus() {
  return useMutation({
    mutationFn: async ({
      slug,
      grade,
      format = "full",
    }: {
      slug: string;
      grade: number;
      format?: "full" | "compact";
    }) => {
      const res = await fetch("/api/admin/curriculum/syllabus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, grade, format }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error ?? "PDF generation failed");
      }

      // Download the PDF
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition");
      const fileNameMatch = disposition?.match(/filename="(.+?)"/);
      const fileName = fileNameMatch?.[1] ?? `syllabus-grade-${grade}.pdf`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return fileName;
    },
  });
}

