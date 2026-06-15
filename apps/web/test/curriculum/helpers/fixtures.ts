import fs from "node:fs";
import path from "node:path";

export type CurriculumE2EFixtures = {
  classId: string;
  className: string;
  organizationId: string;
  organization2Id: string;
  teacherUserId: string;
  orgAdminUserId: string;
  studentUserIds: string[];
  unitLessons: Array<{
    unitId: string;
    unitName: string;
    weekId: string;
    lessonId: string;
    lessonTitle: string;
  }>;
  toolLessonIds: Partial<
    Record<"CV_ANALYSIS" | "AI_INTERVIEW" | "SPEECH_COACH" | "WORK_SIMULATION", string>
  >;
  reflectionLessonId: string | null;
  /** Tab key (`?activity=`) where JournalPlateEditor mounts for the reflection lesson. */
  reflectionJournalTabKey?: string | null;
  seededWorkspaceStudentId: string;
};

const FIXTURE_PATH = path.resolve(
  process.cwd(),
  "test/curriculum/.generated/e2e-fixtures.json",
);

// Module-level cache — safe in Playwright because each worker is a separate
// Node.js process with its own module state. The fixture file is written once
// during global setup (before any worker starts), so concurrent reads are safe.
let cachedFixtures: CurriculumE2EFixtures | null = null;

export function getCurriculumFixtures(): CurriculumE2EFixtures {
  if (cachedFixtures) {
    return cachedFixtures;
  }

  if (!fs.existsSync(FIXTURE_PATH)) {
    throw new Error(
      `Curriculum E2E fixtures not found at ${FIXTURE_PATH}. Run Playwright global setup first.`,
    );
  }

  cachedFixtures = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8")) as CurriculumE2EFixtures;
  return cachedFixtures;
}
