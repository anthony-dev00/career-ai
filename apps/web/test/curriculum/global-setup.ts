import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { FullConfig } from "@playwright/test";
import dotenv from "dotenv";
import type { Prisma } from "@thorneai/db";

type ToolType =
  | "CV_ANALYSIS"
  | "AI_INTERVIEW"
  | "SPEECH_COACH"
  | "WORK_SIMULATION";

type FixtureFile = {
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
  toolLessonIds: Partial<Record<ToolType, string>>;
  reflectionLessonId: string | null;
  reflectionJournalTabKey: string | null;
  seededWorkspaceStudentId: string;
};

const FIXTURE_DIR = path.resolve("test/curriculum/.generated");
const FIXTURE_PATH = path.join(FIXTURE_DIR, "e2e-fixtures.json");

const FIXTURE_IDS = {
  organization: "tho134-local-org",
  organization2: "tho257-local-org-2",
  admin: "tho134-local-admin",
  orgAdmin: "tho134-local-org-admin",
  teacher: "tho134-local-teacher",
  student1: "tho134-local-student-1",
  student2: "tho134-local-student-2",
  student3: "tho134-local-student-3",
  class: "tho134-local-class",
} as const;

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));

// Pin the DB used for seeding to the same instance Playwright's webServer uses
// (`playwright.config.ts` → thorneai_test on :5433). This process inherits the
// shell's `process.env`; developers often have `DATABASE_URL` exported from
// `.env` / direnv pointing at a dev Postgres. Using `??=` left that in place, so
// fixtures were written to the wrong DB while Next served the test DB → 401 on login.
const DEFAULT_E2E_DB = "postgresql://test:test@localhost:5433/thorneai_test";
const DEFAULT_E2E_SHADOW = "postgresql://test:test@localhost:5433/thorneai_shadow";
const DEFAULT_E2E_REDIS = "redis://localhost:6380/3";
const pinnedDb = process.env.CURRICULUM_E2E_DATABASE_URL ?? DEFAULT_E2E_DB;
const pinnedShadow = process.env.CURRICULUM_E2E_SHADOW_DATABASE_URL ?? DEFAULT_E2E_SHADOW;
const pinnedRedis = process.env.CURRICULUM_E2E_REDIS_URL ?? DEFAULT_E2E_REDIS;
process.env.TEST_DATABASE_URL = pinnedDb;
process.env.DATABASE_URL = pinnedDb;
process.env.SHADOW_DATABASE_URL = pinnedShadow;
process.env.TEST_REDIS_URL = pinnedRedis;
process.env.REDIS_URL = pinnedRedis;

// Load other keys from .env*; dotenv does not override keys already set above.
dotenv.config({ path: path.resolve(THIS_DIR, "../../.env.local") });
dotenv.config({ path: path.resolve(THIS_DIR, "../../.env") });
dotenv.config({ path: path.resolve(THIS_DIR, "../../../packages/db/.env") });

let dbModulePromise: Promise<typeof import("@thorneai/db")> | null = null;
let cloneModulePromise:
  | Promise<typeof import("../../src/lib/curriculum/clone")>
  | null = null;

function getDbModule() {
  dbModulePromise ??= import("@thorneai/db");
  return dbModulePromise;
}

function getCloneModule() {
  cloneModulePromise ??= import("../../src/lib/curriculum/clone");
  return cloneModulePromise;
}

const FIXTURE_PASSWORDS = {
  admin: "LocalAdmin123!",
  orgAdmin: "LocalOrgAdmin123!",
  teacher: "LocalTeacher123!",
  student1: "LocalStudent123!",
  student2: "LocalStudent234!",
  student3: "LocalStudent345!",
} as const;

/**
 * Upsert the credential `account` row via the shared
 * `seedCredentialAccount` helper exported by `@thorneai/db`. The helper
 * uses `@better-auth/utils/password`'s scrypt (N=16384, r=16, p=1,
 * dkLen=64) — the exact format `/api/auth/sign-in/email` verifies against.
 * Node's `crypto.scrypt` defaults (r=8) are NOT compatible.
 */
async function ensureCredential(input: {
  userId: string;
  email: string;
  password: string;
}) {
  const { prisma, seedCredentialAccount } = await getDbModule();

  await seedCredentialAccount({
    prisma,
    userId: input.userId,
    password: input.password,
  });
}

async function ensureAdmin() {
  const { prisma } = await getDbModule();

  // Admins are Users with role="admin" + adminRole="OWNER" (single-OWNER
  // invariant enforced by partial unique index `users_admin_role_owner_unique`).
  const admin = await prisma.user.upsert({
    where: { email: "local.admin@thorneai.dev" },
    update: {
      name: "Local Admin",
      role: "admin",
      adminRole: "OWNER",
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
    create: {
      id: FIXTURE_IDS.admin,
      email: "local.admin@thorneai.dev",
      name: "Local Admin",
      role: "admin",
      adminRole: "OWNER",
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  await ensureCredential({
    userId: admin.id,
    email: admin.email,
    password: FIXTURE_PASSWORDS.admin,
  });

  return admin;
}

async function ensureUser(input: {
  id: string;
  email: string;
  name: string;
  password: string;
}) {
  const { prisma } = await getDbModule();

  const user = await prisma.user.upsert({
    where: { email: input.email },
    update: {
      name: input.name,
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
    create: {
      id: input.id,
      email: input.email,
      name: input.name,
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  await ensureCredential({
    userId: user.id,
    email: user.email,
    password: input.password,
  });

  return user;
}

async function ensureMembership(input: {
  organizationId: string;
  userId: string;
  role: "ORG_ADMIN" | "TEACHER" | "STUDENT";
}) {
  const { prisma } = await getDbModule();

  return prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: input.organizationId,
        userId: input.userId,
      },
    },
    update: {
      role: input.role,
      status: "ACTIVE",
      suspended: false,
      joinedAt: new Date(),
    },
    create: {
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
      status: "ACTIVE",
      suspended: false,
      joinedAt: new Date(),
    },
  });
}

async function ensureFixtures() {
  const [{ prisma, CurriculumProgressStatus }, { cloneTemplateToClass }] =
    await Promise.all([getDbModule(), getCloneModule()]);

  const admin = await ensureAdmin();

  const [orgAdmin, teacher, student1, student2, student3] = await Promise.all([
    ensureUser({
      id: FIXTURE_IDS.orgAdmin,
      email: "local.orgadmin@thorneai.dev",
      name: "Local Org Admin",
      password: FIXTURE_PASSWORDS.orgAdmin,
    }),
    ensureUser({
      id: FIXTURE_IDS.teacher,
      email: "local.teacher@thorneai.dev",
      name: "Local Teacher",
      password: FIXTURE_PASSWORDS.teacher,
    }),
    ensureUser({
      id: FIXTURE_IDS.student1,
      email: "local.student@thorneai.dev",
      name: "Local Student One",
      password: FIXTURE_PASSWORDS.student1,
    }),
    ensureUser({
      id: FIXTURE_IDS.student2,
      email: "local.student2@thorneai.dev",
      name: "Local Student Two",
      password: FIXTURE_PASSWORDS.student2,
    }),
    ensureUser({
      id: FIXTURE_IDS.student3,
      email: "local.student3@thorneai.dev",
      name: "Local Student Three",
      password: FIXTURE_PASSWORDS.student3,
    }),
  ]);

  const organization = await prisma.organization.upsert({
    where: { id: FIXTURE_IDS.organization },
    update: {
      name: "Local Demo Org",
      slug: "local-demo-org",
      createdByUser: { connect: { id: admin.id } },
    },
    create: {
      id: FIXTURE_IDS.organization,
      name: "Local Demo Org",
      slug: "local-demo-org",
      createdByUser: { connect: { id: admin.id } },
      tokensMonthly: 5000,
      tokenStartDate: new Date(),
    },
  });

  await Promise.all([
    ensureMembership({
      organizationId: organization.id,
      userId: orgAdmin.id,
      role: "ORG_ADMIN",
    }),
    ensureMembership({
      organizationId: organization.id,
      userId: teacher.id,
      role: "TEACHER",
    }),
    ensureMembership({
      organizationId: organization.id,
      userId: student1.id,
      role: "STUDENT",
    }),
    ensureMembership({
      organizationId: organization.id,
      userId: student2.id,
      role: "STUDENT",
    }),
    ensureMembership({
      organizationId: organization.id,
      userId: student3.id,
      role: "STUDENT",
    }),
  ]);

  await prisma.user.updateMany({
    where: {
      id: { in: [orgAdmin.id, teacher.id, student1.id, student2.id, student3.id] },
    },
    data: {
      activeOrganizationId: organization.id,
      status: "ACTIVE",
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });

  // Mark onboarding complete for all seeded users so the dashboard
  // doesn't redirect them to /onboarding (which causes redirect loops
  // when the auth service is slow in CI).
  await Promise.all(
    [orgAdmin, teacher, student1, student2, student3].map((user) =>
      prisma.userProfile.upsert({
        where: { userId: user.id },
        update: {
          onboardingCompleted: true,
          onboardingCompletedAt: new Date(),
          dashboardTourCompleted: true,
          dashboardTourCompletedAt: new Date(),
        },
        create: {
          userId: user.id,
          onboardingCompleted: true,
          onboardingCompletedAt: new Date(),
          dashboardTourCompleted: true,
          dashboardTourCompletedAt: new Date(),
        },
      }),
    ),
  );

  // Second org for multi-tenant switching tests (THO-257).
  // Org admin gets STUDENT role here so they have two orgs with different roles.
  const organization2 = await prisma.organization.upsert({
    where: { id: FIXTURE_IDS.organization2 },
    update: {
      name: "Local Demo Org 2",
      slug: "local-demo-org-2",
      createdByUser: { connect: { id: admin.id } },
    },
    create: {
      id: FIXTURE_IDS.organization2,
      name: "Local Demo Org 2",
      slug: "local-demo-org-2",
      createdByUser: { connect: { id: admin.id } },
      tokensMonthly: 5000,
      tokenStartDate: new Date(),
    },
  });

  await ensureMembership({
    organizationId: organization2.id,
    userId: orgAdmin.id,
    role: "STUDENT",
  });

  const klass = await prisma.class.upsert({
    where: { id: FIXTURE_IDS.class },
    update: {
      name: "THO-134 Integration Class",
      description: "Fixture-backed curriculum flow class for Playwright E2E.",
      organizationId: organization.id,
      teacherId: teacher.id,
      isActive: true,
      grade: 10,
    },
    create: {
      id: FIXTURE_IDS.class,
      name: "THO-134 Integration Class",
      description: "Fixture-backed curriculum flow class for Playwright E2E.",
      organizationId: organization.id,
      teacherId: teacher.id,
      isActive: true,
      grade: 10,
    },
  });

  await Promise.all(
    [student1, student2, student3].map((student) =>
      prisma.classEnrollment.upsert({
        where: {
          classId_studentId: {
            classId: klass.id,
            studentId: student.id,
          },
        },
        update: { isActive: true },
        create: {
          classId: klass.id,
          studentId: student.id,
          isActive: true,
        },
      }),
    ),
  );

  let template = await prisma.curriculumTemplate.findUnique({
    where: { slug: "4-weeks-pilot-5-days" },
    select: { id: true },
  });

  // Auto-seed when another test suite (e.g. auth e2e) truncated the tables.
  if (!template) {
    const MONOREPO_ROOT = path.resolve(THIS_DIR, "../../../..");
    const DATA_DIR = path.join(MONOREPO_ROOT, "data/curriculum");
    const TEMPLATES_DIR = path.join(DATA_DIR, "templates");
    const GENERATED_DIR = path.join(DATA_DIR, "generated");
    const { seedTemplates, seedLessons } = await import("@thorneai/db");
    console.log("  Curriculum data missing — auto-seeding from data/");
    await seedTemplates(prisma, TEMPLATES_DIR, {
      force: false,
      dryRun: false,
    });
    await seedLessons(prisma, GENERATED_DIR, {
      force: false,
      dryRun: false,
    });
    template = await prisma.curriculumTemplate.findUnique({
      where: { slug: "4-weeks-pilot-5-days" },
      select: { id: true },
    });
    if (!template) {
      throw new Error(
        "Required fixture template 36-weeks-5-days was not found even after auto-seed.",
      );
    }
  }

  const existingCurriculum = await prisma.classCurriculum.findUnique({
    where: { classId: klass.id },
    select: { id: true },
  });

  if (!existingCurriculum) {
    await cloneTemplateToClass(template.id, klass.id, 10);
  }

  const curriculum = await prisma.classCurriculum.findUnique({
    where: { classId: klass.id },
    select: {
      id: true,
      units: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              lessons: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  title: true,
                  reflectionPrompt: true,
                  toolActivityConfig: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!curriculum) {
    throw new Error("Fixture class curriculum was not created.");
  }

  const availableUnitLessons = curriculum.units
    .map((unit) => {
      const firstWeekWithLesson = unit.weeks.find((week) => week.lessons.length > 0);
      const firstLesson = firstWeekWithLesson?.lessons[0] ?? null;
      if (!firstWeekWithLesson || !firstLesson) return null;

      return {
        unitId: unit.id,
        unitName: unit.name,
        weekId: firstWeekWithLesson.id,
        lessonId: firstLesson.id,
        lessonTitle: firstLesson.title,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // We need one distinct unit per tool assignment (4 tools → 4 units).
  // The `4-weeks-pilot-5-days` fixture provides exactly 4 units with
  // lessons seeded under `data/curriculum/generated/4-weeks-pilot/...`.
  if (availableUnitLessons.length < 4) {
    throw new Error(
      `Expected at least 4 unit lessons for fixture seeding but got ${availableUnitLessons.length}. ` +
        "Ensure the fixture curriculum template has at least 4 units, each with at least one lesson.",
    );
  }
  const unitLessons = availableUnitLessons.slice(0, 4);
  const seededToolAssignments = [
    {
      toolType: "CV_ANALYSIS" as const,
      lessonId: unitLessons[0]?.lessonId,
      config: {
        toolType: "CV_ANALYSIS",
        careerCluster: "Information Technology",
        jobRole: "Data Analyst",
      },
    },
    {
      toolType: "SPEECH_COACH" as const,
      lessonId: unitLessons[1]?.lessonId,
      config: {
        toolType: "SPEECH_COACH",
        script: "Introduce yourself and explain one workplace strength in under one minute.",
      },
    },
    {
      toolType: "AI_INTERVIEW" as const,
      lessonId: unitLessons[2]?.lessonId,
      config: {
        toolType: "AI_INTERVIEW",
        careerCluster: "Business Management and Administration",
        jobRole: "Project Coordinator",
      },
    },
    {
      toolType: "WORK_SIMULATION" as const,
      lessonId: unitLessons[3]?.lessonId,
      config: {
        toolType: "WORK_SIMULATION",
        careerCluster: "Marketing",
        jobRole: "Sales Associate",
      },
    },
  ].filter((assignment) => Boolean(assignment.lessonId));

  await Promise.all(
    seededToolAssignments.map((assignment) =>
      prisma.classCurriculumLesson.update({
        where: { id: assignment.lessonId! },
        data: {
          toolActivityConfig: assignment.config as Prisma.InputJsonValue,
        },
      }),
    ),
  );

  const toolLessonIds: Partial<Record<ToolType, string>> = Object.fromEntries(
    seededToolAssignments.map((assignment) => [assignment.toolType, assignment.lessonId!]),
  );
  const toolLessonIdSet = new Set(Object.values(toolLessonIds));
  let reflectionLessonId: string | null = null;
  let reflectionJournalTabKey: string | null = null;

  const { getLessonPlateForRead } = await import("../../src/lib/curriculum/lesson-reader");
  const { extractLessonActivities, lessonContentHasJournalWidget } = await import(
    "../../src/lib/curriculum/lesson-content-utils"
  );

  async function journalTabKeyForLesson(lessonId: string): Promise<string | null> {
    const plateResult = await getLessonPlateForRead({ lessonId, classId: klass.id });
    const plate = plateResult?.plate ?? [];
    if (!lessonContentHasJournalWidget(plate)) {
      return "journal";
    }
    const journalActivity = extractLessonActivities(plate).find(
      (activity) => activity.widgetType === "journal",
    );
    return journalActivity?.stepKey ?? null;
  }

  const reflectionCandidates = curriculum.units.flatMap((unit) =>
    unit.weeks.flatMap((week) =>
      week.lessons.filter(
        (lesson) =>
          Boolean(lesson.reflectionPrompt) &&
          !lesson.toolActivityConfig &&
          !toolLessonIdSet.has(lesson.id),
      ),
    ),
  );

  // Prefer a lesson whose journal is on the standalone Reflection tab (no embedded
  // activity-step journals). Pilot content is usually embedded, so fall back to
  // the first reflection lesson and record which activity tab hosts the editor.
  for (const lesson of reflectionCandidates) {
    const plateResult = await getLessonPlateForRead({
      lessonId: lesson.id,
      classId: klass.id,
    });
    if (!lessonContentHasJournalWidget(plateResult?.plate ?? [])) {
      reflectionLessonId = lesson.id;
      reflectionJournalTabKey = "journal";
      break;
    }
  }

  if (!reflectionLessonId && reflectionCandidates.length > 0) {
    const lesson = reflectionCandidates[0]!;
    reflectionLessonId = lesson.id;
    reflectionJournalTabKey = await journalTabKeyForLesson(lesson.id);
  }

  // Self-heal: if no suitable lesson has a reflectionPrompt (e.g. after a DB
  // reset), patch the first non-tool lesson whose source has no Plate content.
  // A lesson with no CurriculumDoc guarantees lessonContentHasJournalWidget()
  // returns false, so the standalone "Reflection" tab always appears and
  // JournalPlateEditor renders data-testid="reflection-input" for the E2E tests.
  if (!reflectionLessonId) {
    const allCandidateIds = curriculum.units
      .flatMap((u) => u.weeks.flatMap((w) => w.lessons.map((l) => l.id)))
      .filter((id) => !toolLessonIdSet.has(id));

    const bestCandidate = await prisma.classCurriculumLesson.findFirst({
      where: { id: { in: allCandidateIds }, sourceLesson: { docId: null } },
      select: { id: true },
    });
    // Fallback: any non-tool lesson (only if every lesson has a source doc).
    const candidateId = bestCandidate?.id ?? allCandidateIds[0] ?? null;

    if (candidateId) {
      await prisma.classCurriculumLesson.update({
        where: { id: candidateId },
        data: {
          reflectionPrompt:
            "Reflect on what you learned in this lesson. What surprised you most, and how might you apply it?",
        },
      });
      reflectionLessonId = candidateId;
      reflectionJournalTabKey = await journalTabKeyForLesson(candidateId);
    }
  }

  if (reflectionLessonId && !reflectionJournalTabKey) {
    reflectionJournalTabKey = await journalTabKeyForLesson(reflectionLessonId);
  }

  // Reset completion state for students used in reflection/completion tests so
  // each run starts clean. Without this, lesson completion from run N causes
  // the journal to render read-only in run N+1 (reflection-input not found).
  // student2's progress is seeded fresh below, so only reset student1 + student3.
  await prisma.studentLessonProgress.deleteMany({
    where: {
      classId: klass.id,
      userId: { in: [student1.id, student3.id] },
    },
  });

  // Unlock the seeded reflection lesson for the students that complete it in E2E.
  // These tests intentionally start clean, but direct navigation to a later
  // lesson is blocked unless earlier lessons are completed.
  if (reflectionLessonId) {
    const orderedLessonIds = curriculum.units.flatMap((unit) =>
      unit.weeks.flatMap((week) => week.lessons.map((lesson) => lesson.id)),
    );
    const reflectionIndex = orderedLessonIds.indexOf(reflectionLessonId);
    if (reflectionIndex === -1) {
      throw new Error(
        `reflectionLessonId ${reflectionLessonId} was not found in the seeded curriculum lesson order`,
      );
    }
    const prerequisiteLessonIds = orderedLessonIds.slice(0, reflectionIndex);
    const reflectionTestStudentIds = [student1.id, student3.id];
    await Promise.all(
      reflectionTestStudentIds.flatMap((userId) =>
        prerequisiteLessonIds.map((classLessonId) =>
          prisma.studentLessonProgress.upsert({
            where: {
              userId_classLessonId: {
                userId,
                classLessonId,
              },
            },
            update: {
              classId: klass.id,
              status: CurriculumProgressStatus.COMPLETED,
              startedAt: new Date(),
              completedAt: new Date(),
            },
            create: {
              userId,
              classId: klass.id,
              classLessonId,
              status: CurriculumProgressStatus.COMPLETED,
              startedAt: new Date(),
              completedAt: new Date(),
            },
          }),
        ),
      ),
    );
  }

  const seedLessonId = unitLessons[0]?.lessonId ?? null;
  if (seedLessonId) {
    const progress = await prisma.studentLessonProgress.upsert({
      where: {
        userId_classLessonId: {
          userId: student2.id,
          classLessonId: seedLessonId,
        },
      },
      update: {
        classId: klass.id,
        status: CurriculumProgressStatus.COMPLETED,
        reflection: "Seeded reflection for teacher dashboard verification.",
        startedAt: new Date(),
        completedAt: new Date(),
      },
      create: {
        userId: student2.id,
        classId: klass.id,
        classLessonId: seedLessonId,
        status: CurriculumProgressStatus.COMPLETED,
        reflection: "Seeded reflection for teacher dashboard verification.",
        startedAt: new Date(),
        completedAt: new Date(),
      },
    });

    await prisma.studentLessonWorkspace.upsert({
      where: { lessonProgressId: progress.id },
      update: {
        journalContent: {
          blocks: [
            {
              type: "paragraph",
              children: [{ text: "Seeded journal content for THO-134 teacher review." }],
            },
          ],
        } as Prisma.InputJsonValue,
        goalPlanData: {
          templateId: "career-goal-plan",
          title: "Seeded career goal",
          sections: [],
          lastUpdated: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
      create: {
        studentId: student2.id,
        lessonProgressId: progress.id,
        journalContent: {
          blocks: [
            {
              type: "paragraph",
              children: [{ text: "Seeded journal content for THO-134 teacher review." }],
            },
          ],
        } as Prisma.InputJsonValue,
        goalPlanData: {
          templateId: "career-goal-plan",
          title: "Seeded career goal",
          sections: [],
          lastUpdated: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });
  }

  const payload: FixtureFile = {
    classId: klass.id,
    className: klass.name,
    organizationId: organization.id,
    organization2Id: organization2.id,
    teacherUserId: teacher.id,
    orgAdminUserId: orgAdmin.id,
    studentUserIds: [student1.id, student2.id, student3.id],
    unitLessons,
    toolLessonIds,
    reflectionLessonId,
    reflectionJournalTabKey,
    seededWorkspaceStudentId: student2.id,
  };

  await fs.mkdir(FIXTURE_DIR, { recursive: true });
  await fs.writeFile(FIXTURE_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

/**
 * Wait for the database to accept connections before seeding fixtures.
 * CI services (GitHub Actions) can occasionally be slow to respond after
 * cached build steps, causing ECONNREFUSED on the first connection attempt.
 */
async function waitForDatabase(maxRetries = 10, delayMs = 1000): Promise<void> {
  const { prisma } = await getDbModule();
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      const errorCode = (err as { errorCode?: string }).errorCode;
      const name = (err as { name?: string }).name;
      // Retry on network errors, Prisma connectivity errors (P1001/P1xxx),
      // and Prisma client initialization errors.
      const isRetryable =
        code === "ECONNREFUSED" ||
        code === "ENOTFOUND" ||
        code?.startsWith("P100") ||
        errorCode?.startsWith("P100") ||
        name === "PrismaClientInitializationError";
      if (!isRetryable) throw err;
      if (attempt === maxRetries) {
        throw new Error(
          `Database not reachable after ${maxRetries} attempts (DATABASE_URL=${process.env.DATABASE_URL?.replace(/\/\/.*@/, "//***@")})`,
        );
      }
      console.log(`⏳  Database not ready (attempt ${attempt}/${maxRetries}), retrying in ${delayMs}ms…`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

export default async function globalSetup(_config: FullConfig) {
  const { prisma } = await getDbModule();
  let disconnectTestRedis: (() => Promise<void>) | null = null;
  try {
    const [setupModule, redisModule] = await Promise.all([
      import("@thorneai/test-utils/db/setup"),
      import("@thorneai/test-utils/db/redis"),
    ]);
    const { migrateTestDatabase } = setupModule;
    const { flushTestRedis } = redisModule;
    disconnectTestRedis = redisModule.disconnectTestRedis;

    await waitForDatabase();
    await migrateTestDatabase();
    await flushTestRedis();
    await ensureFixtures();
  } finally {
    await disconnectTestRedis?.();
    await prisma.$disconnect();
  }
}

const directRunPath = process.argv[1];
if (directRunPath && import.meta.url === pathToFileURL(directRunPath).href) {
  globalSetup({} as FullConfig).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
