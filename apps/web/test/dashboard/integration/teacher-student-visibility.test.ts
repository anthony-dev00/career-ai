/**
 * Integration tests for teacher dashboard visibility — THO-134
 *
 * "Verify teacher dashboard shows all student work"
 *
 * Covers:
 *   GET /curriculum/classes/[classId]/students
 *     - role guard: student → 403
 *     - teacher sees enrolled students
 *
 *   GET /curriculum/classes/[classId]/teacher/progress
 *     - 401 when unauthenticated
 *     - 403 when a STUDENT role calls it
 *     - 403 when a TEACHER calls it for a class they don't own
 *     - teacher sees enrolled student list including lesson-progress data
 *     - class-wide stats (overallPercent) reflect completed lessons
 *
 *   GET /curriculum/classes/[classId]/teacher/summary
 *     - 403 for student role
 *     - 404 when no active curriculum exists
 *     - summary shows totalStudents and avgCompletionPercent after progress rows
 *
 * Still mocked:
 *   - `@/utils/auth` — injects userId + session claims without real cookies.
 *   - `@/lib/server/api-errors` — suppresses stdout in CI.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const msg = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { GET as getStudents } from "@/app/api/curriculum/classes/[classId]/students/route";
import { GET as getTeacherProgress } from "@/app/api/curriculum/classes/[classId]/teacher/progress/route";
import { GET as getTeacherSummary } from "@/app/api/curriculum/classes/[classId]/teacher/summary/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import { seedClassroom, type SeededClassroom } from "../../curriculum/helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

function authAs(
  userId: string | null,
  organizationId?: string | null,
  role?: string,
): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: organizationId ?? null,
            organizationRole: role ?? null,
          },
        } as never)
      : null,
  });
}

// ---------------------------------------------------------------------------
// Request factories
// ---------------------------------------------------------------------------

function makeGetRequest(url: string): NextRequest {
  return new NextRequest(url);
}

// ---------------------------------------------------------------------------
// Tests: GET /curriculum/classes/[classId]/students
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/students (teacher visibility)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
  });

  it("returns 403 when a STUDENT calls the students list endpoint", async () => {
    authAs(classroom.student.id, classroom.org.id, "STUDENT");

    const res = await getStudents(
      makeGetRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/students`,
      ),
      { params: Promise.resolve({ classId: classroom.class.id }) },
    );

    expect(res.status).toBe(403);
  });

  it("teacher sees the enrolled student in the class student list", async () => {
    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");

    const res = await getStudents(
      makeGetRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/students`,
      ),
      { params: Promise.resolve({ classId: classroom.class.id }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      userId: classroom.student.id,
      email: classroom.student.email,
      status: "ACTIVE",
    });
  });

  it("teacher does NOT see inactive enrollments", async () => {
    // Deactivate the student's enrollment
    await prisma.classEnrollment.update({
      where: {
        classId_studentId: {
          classId: classroom.class.id,
          studentId: classroom.student.id,
        },
      },
      data: { isActive: false },
    });

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");

    const res = await getStudents(
      makeGetRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/students`,
      ),
      { params: Promise.resolve({ classId: classroom.class.id }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /curriculum/classes/[classId]/teacher/progress
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/teacher/progress", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({ unitCount: 1, weeksPerUnit: 1, lessonsPerWeek: 2 });
  });

  async function invokeProgress(classId: string): Promise<Response> {
    return getTeacherProgress(
      makeGetRequest(
        `http://localhost/api/curriculum/classes/${classId}/teacher/progress`,
      ),
      { params: Promise.resolve({ classId }) },
    );
  }

  it("returns 401 when the user is unauthenticated", async () => {
    authAs(null);
    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Unauthorized" });
  });

  it("returns 403 when a STUDENT calls the teacher progress endpoint", async () => {
    authAs(classroom.student.id, classroom.org.id, "STUDENT");
    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "Forbidden" });
  });

  it("returns 403 when a TEACHER calls the endpoint for a class they don't own", async () => {
    const otherClassroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
    // classroom.teacher tries to access otherClassroom's progress
    authAs(classroom.teacher.id, otherClassroom.org.id, "TEACHER");
    const res = await invokeProgress(otherClassroom.class.id);
    // The teacher is not a member of otherClassroom.org → 403
    expect(res.status).toBe(403);
  });

  it("returns 200 with empty data array when no students are enrolled", async () => {
    const emptyClassroom = await seedClassroom({
      unitCount: 1,
      lessonsPerWeek: 1,
      enrollStudent: false,
    });
    authAs(emptyClassroom.teacher.id, emptyClassroom.org.id, "TEACHER");

    const res = await invokeProgress(emptyClassroom.class.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual([]);
  });

  it("teacher sees enrolled student with 0% completion before any lessons are done", async () => {
    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");

    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(1);
    const student = body.data[0];
    expect(student.userId).toBe(classroom.student.id);
    expect(student.overallPercent).toBe(0);
    expect(student.peerReviewsGiven).toBe(0);
    expect(student.peerReviewsReceived).toBe(0);
  });

  it("teacher sees updated lesson completion after student completes lessons", async () => {
    // Create completed progress rows for both lessons
    for (const lesson of classroom.lessons) {
      await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "COMPLETED",
          startedAt: new Date(),
          completedAt: new Date(),
        },
      });
    }

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(1);
    const student = body.data[0];
    expect(student.userId).toBe(classroom.student.id);
    expect(student.overallPercent).toBe(100);
  });

  it("teacher sees partial completion when only some lessons are done", async () => {
    // Complete only the first lesson out of 2
    const [firstLesson] = classroom.lessons;
    await prisma.studentLessonProgress.create({
      data: {
        userId: classroom.student.id,
        classId: classroom.class.id,
        classLessonId: firstLesson!.id,
        status: "COMPLETED",
        startedAt: new Date(),
        completedAt: new Date(),
      },
    });

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    const student = body.data[0];
    expect(student.overallPercent).toBe(50);
  });

  it("peer review counts appear in the teacher progress view", async () => {
    // Create a second student for peer review pairing
    const secondStudent = await prisma.user.create({
      data: { email: `peer-student-${classroom.class.id}@test.example` },
    });
    await prisma.organizationMember.create({
      data: {
        userId: secondStudent.id,
        organizationId: classroom.org.id,
        role: "STUDENT",
        status: "ACTIVE",
      },
    });
    await prisma.classEnrollment.create({
      data: {
        classId: classroom.class.id,
        studentId: secondStudent.id,
        isActive: true,
      },
    });

    // Create a submitted peer review: classroom.student reviews secondStudent
    await prisma.peerReviewAssignment.create({
      data: {
        classId: classroom.class.id,
        lessonId: classroom.lessons[0]!.id,
        reviewerId: classroom.student.id,
        revieweeId: secondStudent.id,
        sharedItemType: "JOURNAL",
        feedback: { text: "Good work" },
        submittedAt: new Date(),
      },
    });

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeProgress(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    const reviewerRow = body.data.find(
      (d: { userId: string }) => d.userId === classroom.student.id,
    );
    const revieweeRow = body.data.find(
      (d: { userId: string }) => d.userId === secondStudent.id,
    );

    expect(reviewerRow?.peerReviewsGiven).toBe(1);
    expect(reviewerRow?.peerReviewsReceived).toBe(0);
    expect(revieweeRow?.peerReviewsGiven).toBe(0);
    expect(revieweeRow?.peerReviewsReceived).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /curriculum/classes/[classId]/teacher/summary
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/teacher/summary", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({ unitCount: 1, weeksPerUnit: 1, lessonsPerWeek: 2 });
  });

  async function invokeSummary(classId: string, threshold?: number): Promise<Response> {
    const url = new URL(
      `http://localhost/api/curriculum/classes/${classId}/teacher/summary`,
    );
    if (threshold !== undefined) {
      url.searchParams.set("threshold", String(threshold));
    }
    return getTeacherSummary(makeGetRequest(url.toString()), {
      params: Promise.resolve({ classId }),
    });
  }

  it("returns 403 when a STUDENT calls the summary endpoint", async () => {
    authAs(classroom.student.id, classroom.org.id, "STUDENT");
    const res = await invokeSummary(classroom.class.id);
    expect(res.status).toBe(403);
  });

  it("returns 404 when the class has no active curriculum", async () => {
    const noCurriculumClass = await prisma.class.create({
      data: {
        name: "No Curriculum Class",
        organizationId: classroom.org.id,
        teacherId: classroom.teacher.id,
        grade: 9,
        isActive: true,
      },
    });

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeSummary(noCurriculumClass.id);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({
      error: "No active curriculum for this class",
    });
  });

  it("returns totalStudents = 1 and null averages before any lessons are completed", async () => {
    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeSummary(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.totalStudents).toBe(1);
    // avgCompletionPercent is 0 (not null) because the student is enrolled but done 0%
    expect(body.avgCompletionPercent).toBe(0);
    expect(body.avgQuizScore).toBeNull();
    expect(body.avgTestScore).toBeNull();
    expect(body.units).toHaveLength(1);
  });

  it("avgCompletionPercent reflects all students having completed all lessons", async () => {
    // Complete all lessons for the student
    for (const lesson of classroom.lessons) {
      await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "COMPLETED",
          startedAt: new Date(),
          completedAt: new Date(),
        },
      });
    }

    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeSummary(classroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.avgCompletionPercent).toBe(100);
  });

  it("studentsNeedingAttentionCount counts students below the threshold", async () => {
    // With 0% completion and default threshold of 70, the student needs attention
    authAs(classroom.teacher.id, classroom.org.id, "TEACHER");
    const res = await invokeSummary(classroom.class.id, 70);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.studentsNeedingAttentionCount).toBe(1);
    expect(body.attentionThresholdPercent).toBe(70);
  });

  it("returns totalStudents: 0 and null averages when no students are enrolled", async () => {
    const emptyClassroom = await seedClassroom({
      unitCount: 1,
      lessonsPerWeek: 2,
      enrollStudent: false,
    });
    authAs(emptyClassroom.teacher.id, emptyClassroom.org.id, "TEACHER");

    const res = await invokeSummary(emptyClassroom.class.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.totalStudents).toBe(0);
    expect(body.avgCompletionPercent).toBeNull();
  });
});
