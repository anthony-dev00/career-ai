/**
 * Phase 5: Seed development-only users, organization, classes, and enrollments.
 *
 * This phase ONLY runs when NODE_ENV=development. It creates:
 *   - 1 admin (admin@local.dev)
 *   - 1 organization (pooled, 1k credits)
 *   - 1 org admin user (org-admin@local.dev)
 *   - 2 teachers (teacher1@local.dev, teacher2@local.dev)
 *   - 16 students (student1..16@local.dev)
 *   - 4 classes (2 per teacher: 1 started + invite code, 1 not started)
 *   - 4 full curriculum clones (one per class)
 *   - 8 class enrollments (2 students per class, students 9-16 unassigned)
 *
 * Auth note: each seeded user gets a credential `account` row written by
 * the shared `seedCredentialAccount` helper (see `../credential.ts`). The
 * `password` column uses `@better-auth/utils/password`'s scrypt format,
 * which is what better-auth's `/api/auth/sign-in/email` verifies against.
 *
 * Legacy `User.passwordHash` is also populated for any callers that still
 * read it (reset-password, sso-identity-delete), but better-auth login
 * uses the account row exclusively.
 */
import crypto from "node:crypto";
import { cloneTemplateToClass } from "../curriculum/clone.js";
import { seedCredentialAccount } from "../credential.js";

// ─── Legacy password hashing (User.passwordHash only) ───────────────
//
// `User.passwordHash` is the legacy column read by older code paths
// (reset-password, sso-identity-delete). It uses Node's default
// `crypto.scrypt` (r=8). Better-auth login does NOT verify against this
// column — it verifies the credential `account.password` row instead,
// written via `seedCredentialAccount` below.

async function hashLegacyPassword(password: string): Promise<string> {
  const { promisify } = await import("node:util");
  const scryptAsync = promisify(crypto.scrypt);
  const salt = crypto.randomBytes(16);
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

// ─── Invite code generator ──────────────────────────────────

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let code = "";
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

// ─── Constants ──────────────────────────────────────────────

const DEV_PASSWORD = "12345678";
const NUM_STUDENTS = 16;
const STUDENTS_PER_CLASS = 2;

interface SeedUsersResult {
  admins: number;
  users: number;
  classes: number;
  enrollments: number;
  curriculumClones: number;
}

// ─── Main ───────────────────────────────────────────────────

export async function seedUsers(prisma: any): Promise<SeedUsersResult> {
  const legacyPasswordHash = await hashLegacyPassword(DEV_PASSWORD);
  const now = new Date();
  const oneYearFromNow = new Date(now);
  oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);

  // ── 1. Admin (as a User with role="admin") ───────────────
  // The seed admin is a User row with role="admin", adminRole="OWNER".

  const admin = await prisma.user.upsert({
    where: { email: "admin@local.dev" },
    create: {
      name: "Admin",
      email: "admin@local.dev",
      passwordHash: legacyPasswordHash,
      role: "admin",
      adminRole: "OWNER",
      status: "ACTIVE",
      emailVerified: true,
    },
    update: {},
    select: { id: true },
  });
  await seedCredentialAccount({
    prisma,
    userId: admin.id,
    password: DEV_PASSWORD,
  });
  console.log("  [users] ✓ Admin: admin@local.dev");

  // ── 2. Organization ───────────────────────────────────────

  const org = await prisma.organization.upsert({
    where: { slug: "test-org" },
    create: {
      name: "Test Organization",
      slug: "test-org",
      billingModel: "POOLED",
      tokenStartDate: now,
      tokenEndDate: oneYearFromNow,
      createdByUserId: admin.id,
    },
    update: {},
  });
  console.log("  [users] ✓ Organization: Test Organization (pooled)");

  // ── 3. Credit pool (1000 credits) ─────────────────────────

  await prisma.creditPool.upsert({
    where: { organizationId: org.id },
    create: {
      organizationId: org.id,
      creditsTotal: 1000,
      creditsUsed: 0,
    },
    update: {},
  });
  console.log("  [users] ✓ Credit pool: 1000 credits");

  // ── 4. Find the best curriculum template ───────────────────
  // Pick the published template that actually has generated content
  // (lessons, quizzes, and tests seeded into its weeks).

  const template = await prisma.curriculumTemplate.findFirst({
    where: {
      isPublished: true,
      units: {
        some: {
          weeks: {
            some: {
              lessons: { some: {} },
              quizzes: { some: {} },
              tests: { some: {} },
            },
          },
        },
      },
    },
    select: { id: true, name: true },
  });

  if (!template) {
    throw new Error(
      "No published curriculum template with lessons, quizzes, and tests found. Run curriculum seeds (phases 0-3) first.",
    );
  }
  // Detect the grade from existing lessons in this template
  const sampleLesson = await prisma.curriculumLesson.findFirst({
    where: { week: { unit: { templateId: template.id } } },
    select: { grade: true },
  });
  const grade = sampleLesson?.grade ?? 10;
  console.log(`  [users] ✓ Using template: "${template.name}" (grade ${grade})`);

  // ── 5. Org curriculum subscription ────────────────────────

  await prisma.orgCurriculumSubscription.upsert({
    where: {
      organizationId_templateId: {
        organizationId: org.id,
        templateId: template.id,
      },
    },
    create: {
      organizationId: org.id,
      templateId: template.id,
    },
    update: {},
  });
  console.log("  [users] ✓ Org subscribed to curriculum template");

  // ── 6. Org Admin user ─────────────────────────────────────

  const orgAdmin = await upsertUserWithMembership(prisma, {
    email: "org-admin@local.dev",
    name: "Org Admin",
    legacyPasswordHash,
    organizationId: org.id,
    role: "ORG_ADMIN",
  });
  console.log("  [users] ✓ Org Admin: org-admin@local.dev");

  // ── 7. Teachers ───────────────────────────────────────────

  const teachers: Array<{ id: string; name: string }> = [];
  for (let i = 1; i <= 2; i++) {
    const teacher = await upsertUserWithMembership(prisma, {
      email: `teacher${i}@local.dev`,
      name: `Teacher ${i}`,
      legacyPasswordHash,
      organizationId: org.id,
      role: "TEACHER",
    });
    teachers.push({ id: teacher.id, name: `Teacher ${i}` });
    console.log(`  [users] ✓ Teacher ${i}: teacher${i}@local.dev`);
  }

  // ── 8. Students ───────────────────────────────────────────

  const students: Array<{ id: string; name: string }> = [];
  for (let i = 1; i <= NUM_STUDENTS; i++) {
    const student = await upsertUserWithMembership(prisma, {
      email: `student${i}@local.dev`,
      name: `Test Student ${i}`,
      legacyPasswordHash,
      organizationId: org.id,
      role: "STUDENT",
    });
    students.push({ id: student.id, name: `Test Student ${i}` });
  }
  console.log(
    `  [users] ✓ ${NUM_STUDENTS} students (student1..${NUM_STUDENTS}@local.dev)`,
  );

  // ── 9. Classes (2 per teacher) ────────────────────────────

  interface ClassInfo {
    id: string;
    name: string;
    teacherName: string;
    started: boolean;
    hasInviteCode: boolean;
    inviteCode?: string;
  }

  const classes: ClassInfo[] = [];
  let studentIndex = 0;

  for (const teacher of teachers) {
    for (let classNum = 1; classNum <= 2; classNum++) {
      const className = `${teacher.name} Class ${classNum}`;
      const isStarted = classNum === 1; // Class 1: started, Class 2: not started
      const hasInviteCode = classNum === 1; // Class 1: has code, Class 2: no code

      // Upsert class
      const existing = await prisma.class.findFirst({
        where: {
          name: className,
          organizationId: org.id,
          teacherId: teacher.id,
        },
        select: { id: true },
      });

      let classRecord: { id: string };
      if (existing) {
        classRecord = existing;
      } else {
        classRecord = await prisma.class.create({
          data: {
            name: className,
            organizationId: org.id,
            teacherId: teacher.id,
            grade,
            isActive: true,
            startsAt: isStarted ? new Date() : null,
          },
        });
      }

      // Invite code
      let inviteCode: string | undefined;
      if (hasInviteCode) {
        const existingCode = await prisma.classInviteCode.findFirst({
          where: { classId: classRecord.id },
          select: { code: true },
        });

        if (existingCode) {
          inviteCode = existingCode.code;
        } else {
          inviteCode = generateInviteCode();
          await prisma.classInviteCode.create({
            data: {
              classId: classRecord.id,
              code: inviteCode,
              isActive: true,
            },
          });
        }
      }

      // Clone curriculum into class
      const existingCurriculum = await prisma.classCurriculum.findUnique({
        where: { classId: classRecord.id },
        select: { id: true },
      });

      if (!existingCurriculum) {
        const result = await cloneTemplateToClass(
          prisma,
          template.id,
          classRecord.id,
          grade,
        );
        console.log(
          `  [users] ✓ Cloned curriculum for "${className}" (${result.unitsCloned}u/${result.weeksCloned}w/${result.lessonsCloned}l/${result.quizzesCloned}q/${result.testsCloned}t)`,
        );
      } else {
        console.log(`  [users] ✓ Curriculum already exists for "${className}"`);
      }

      // Enroll 2 students per class
      for (let s = 0; s < STUDENTS_PER_CLASS; s++) {
        const student = students[studentIndex++];
        await prisma.classEnrollment.upsert({
          where: {
            classId_studentId: {
              classId: classRecord.id,
              studentId: student.id,
            },
          },
          create: {
            classId: classRecord.id,
            studentId: student.id,
            isActive: true,
          },
          update: {},
        });
      }

      classes.push({
        id: classRecord.id,
        name: className,
        teacherName: teacher.name,
        started: isStarted,
        hasInviteCode,
        inviteCode,
      });

      const codeStr = inviteCode ? ` [code: ${inviteCode}]` : "";
      const startStr = isStarted ? " (started)" : " (not started)";
      console.log(`  [users] ✓ Class: "${className}"${startStr}${codeStr}`);
    }
  }

  // ── 10. Print credentials summary ─────────────────────────

  console.log("\n=== Dev Seed Credentials ===\n");

  console.log("Admin:");
  console.log(`  admin@local.dev / ${DEV_PASSWORD}\n`);

  console.log("Org Admin:");
  console.log(`  org-admin@local.dev / ${DEV_PASSWORD}\n`);

  console.log("Teachers:");
  for (let i = 1; i <= 2; i++) {
    console.log(`  teacher${i}@local.dev / ${DEV_PASSWORD}`);
  }

  console.log("\nStudents (enrolled):");
  let enrolledIdx = 0;
  for (const cls of classes) {
    for (let s = 0; s < STUDENTS_PER_CLASS; s++) {
      const studentNum = enrolledIdx + 1;
      console.log(
        `  student${studentNum}@local.dev / ${DEV_PASSWORD}  → ${cls.name}`,
      );
      enrolledIdx++;
    }
  }

  console.log("\nStudents (unassigned):");
  for (let i = enrolledIdx + 1; i <= NUM_STUDENTS; i++) {
    console.log(`  student${i}@local.dev / ${DEV_PASSWORD}`);
  }

  console.log("");

  return {
    admins: 1,
    users: 1 + 2 + NUM_STUDENTS, // org admin + teachers + students
    classes: classes.length,
    enrollments: classes.length * STUDENTS_PER_CLASS,
    curriculumClones: classes.length,
  };
}

// ─── Helpers ────────────────────────────────────────────────

async function upsertUserWithMembership(
  prisma: any,
  opts: {
    email: string;
    name: string;
    legacyPasswordHash: string;
    organizationId: string;
    role: "STUDENT" | "TEACHER" | "ORG_ADMIN";
  },
): Promise<{ id: string }> {
  const user = await prisma.user.upsert({
    where: { email: opts.email },
    create: {
      email: opts.email,
      name: opts.name,
      passwordHash: opts.legacyPasswordHash,
      status: "ACTIVE",
      emailVerified: true,
      activeOrganizationId: opts.organizationId,
    },
    update: {
      emailVerified: true,
      activeOrganizationId: opts.organizationId,
    },
    select: { id: true },
  });

  await seedCredentialAccount({
    prisma,
    userId: user.id,
    password: DEV_PASSWORD,
  });

  // Ensure organization membership exists
  const existingMember = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: opts.organizationId,
        userId: user.id,
      },
    },
    select: { id: true },
  });

  if (!existingMember) {
    await prisma.organizationMember.create({
      data: {
        organizationId: opts.organizationId,
        userId: user.id,
        role: opts.role,
        status: "ACTIVE",
        joinedAt: new Date(),
      },
    });
  }

  return user;
}
