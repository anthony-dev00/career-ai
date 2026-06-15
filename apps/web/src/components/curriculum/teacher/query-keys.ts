export const TEACHER_QUERY_KEYS = {
  classes: ["curriculum", "classes"] as const,
  studentProgress: (classId: string) =>
    ["curriculum", "classes", classId, "teacher", "progress"] as const,
  workspace: (classId: string, userId: string) =>
    ["curriculum", "classes", classId, "teacher", "workspaces", userId] as const,
  batchWorkspace: (classId: string, lessonId: string) =>
    ["curriculum", "classes", classId, "teacher", "workspaces", "lesson", lessonId] as const,
  curriculumLessons: (classId: string) =>
    ["curriculum", "classes", classId, "curriculum", "lessons"] as const,
} as const;
