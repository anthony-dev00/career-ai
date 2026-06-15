/**
 * Integration tests for the teacher-facing workspace view APIs.
 *
 * Routes under test:
 *   GET /curriculum/classes/[classId]/teacher/workspaces
 *        ?lessonId=<id>           — batch view: all students for one lesson
 *   GET /curriculum/classes/[classId]/teacher/workspaces/[userId]
 *        ?page=&pageSize=         — paginated per-student workspace history
 *
 * Both routes require the caller to be an active non-student org member
 * with teacher-level access to the class.
 *
 * Still mocked:
 *   - `@/utils/auth`           — inject identity + session.user.organizationId
 *   - `@/lib/server/api-errors` — suppress log noise in tests
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { GET as getBatchWorkspaces } from "@/app/api/curriculum/classes/[classId]/teacher/workspaces/route";
import { GET as getStudentWorkspaces } from "@/app/api/curriculum/classes/[classId]/teacher/workspaces/[userId]/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import { seedClassroom, type SeededClassroom } from "../../helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);

interface SessionOverrides {
  userId: string | null;
  organizationId?: string | null;
}

function authAs({ userId, organizationId }: SessionOverrides): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: organizationId ?? null,
          },
        } as never)
      : null,
  });
}

// ── Batch workspaces route helpers ──────────────────────────────────────────

function makeBatchRequest(
  classId: string,
  lessonId: string,
): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/teacher/workspaces?lessonId=${lessonId}`,
    { method: "GET" },
  );
}

async function invokeBatch(
  classroom: SeededClassroom,
  lessonId: string,
) {
  return getBatchWorkspaces(makeBatchRequest(classroom.class.id, lessonId), {
    params: Promise.resolve({ classId: classroom.class.id }),
  });
}

// ── Per-student workspaces route helpers ─────────────────────────────────────

function makeStudentRequest(
  classId: string,
  studentId: string,
  page?: number,
  pageSize?: number,
): NextRequest {
  const params = new URLSearchParams();
  if (page !== undefined) params.set("page", String(page));
  if (pageSize !== undefined) params.set("pageSize", String(pageSize));
  const qs = params.toString() ? `?${params.toString()}` : "";
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/teacher/workspaces/${studentId}${qs}`,
    { method: "GET" },
  );
}

async function invokeStudentHistory(
  classroom: SeededClassroom,
  studentId: string,
  page?: number,
  pageSize?: number,
) {
  return getStudentWorkspaces(
    makeStudentRequest(classroom.class.id, studentId, page, pageSize),
    {
      params: Promise.resolve({ classId: classroom.class.id, userId: studentId }),
    },
  );
}

// ─────────────────────────────────────────────────────────────────────────────

describe("GET /teacher/workspaces?lessonId=<id> (batch) (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    // Default: teacher authenticated with the org
    authAs({ userId: classroom.teacher.id, organizationId: classroom.org.id });
  });

  it("returns 401 when unauthenticated", async () => {
    authAs({ userId: null });
    const res = await invokeBatch(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(401);
  });

  it("returns 400 when organizationId is absent from session", async () => {
    authAs({ userId: classroom.teacher.id, organizationId: null });
    const res = await invokeBatch(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(400);
  });

  it("returns 403 when caller is a student", async () => {
    authAs({ userId: classroom.student.id, organizationId: classroom.org.id });
    const res = await invokeBatch(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(403);
  });

  it("returns 400 when lessonId query param is missing", async () => {
    const res = await getBatchWorkspaces(
      new NextRequest(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/teacher/workspaces`,
        { method: "GET" },
      ),
      { params: Promise.resolve({ classId: classroom.class.id }) },
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/lessonId/i);
  });

  it("returns 404 when lesson does not belong to this class", async () => {
    const otherClass = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
    const res = await invokeBatch(classroom, otherClass.lessons[0].id);
    expect(res.status).toBe(404);
  });

  it("returns all enrolled students with null workspace when none have started", async () => {
    const lesson = classroom.lessons[0];
    const res = await invokeBatch(classroom, lesson.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.lessonId).toBe(lesson.id);
    expect(body.data.students).toHaveLength(1);
    expect(body.data.students[0].userId).toBe(classroom.student.id);
    expect(body.data.students[0].status).toBe("NOT_STARTED");
    expect(body.data.students[0].workspace).toBeNull();
  });

  it("returns student workspace data when student has written journal", async () => {
    const lesson = classroom.lessons[0];
    const journalContent = { text: "Student journal entry" };

    // Create a progress + workspace record for the enrolled student
    const progress = await prisma.studentLessonProgress.create({
      data: {
        userId: classroom.student.id,
        classId: classroom.class.id,
        classLessonId: lesson.id,
        status: "IN_PROGRESS",
        startedAt: new Date(),
      },
    });
    await prisma.studentLessonWorkspace.create({
      data: {
        studentId: classroom.student.id,
        lessonProgressId: progress.id,
        journalContent,
      },
    });

    const res = await invokeBatch(classroom, lesson.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    const studentData = body.data.students.find(
      (s: { userId: string }) => s.userId === classroom.student.id,
    );
    expect(studentData).toBeDefined();
    expect(studentData.workspace).not.toBeNull();
    expect(studentData.workspace.journalContent).toEqual(journalContent);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("GET /teacher/workspaces/[userId] (per-student history) (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    authAs({ userId: classroom.teacher.id, organizationId: classroom.org.id });
  });

  it("returns 401 when unauthenticated", async () => {
    authAs({ userId: null });
    const res = await invokeStudentHistory(classroom, classroom.student.id);
    expect(res.status).toBe(401);
  });

  it("returns 403 when caller is a student", async () => {
    authAs({ userId: classroom.student.id, organizationId: classroom.org.id });
    const res = await invokeStudentHistory(classroom, classroom.student.id);
    expect(res.status).toBe(403);
  });

  it("returns 404 when student is not enrolled in the class", async () => {
    const unenrolled = await prisma.user.create({
      data: { email: `unenrolled-ws-hist-${classroom.class.id}@test.example` },
    });
    const res = await invokeStudentHistory(classroom, unenrolled.id);
    expect(res.status).toBe(404);
  });

  it("returns empty data array with pagination when student has no progress", async () => {
    const res = await invokeStudentHistory(classroom, classroom.student.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toEqual([]);
    expect(body.pagination.totalCount).toBe(0);
  });

  it("returns student workspace data across multiple lessons", async () => {
    const [lesson1, lesson2] = classroom.lessons;
    const journal1 = { text: "Entry for lesson 1" };
    const journal2 = { text: "Entry for lesson 2" };

    for (const [lesson, journal] of [
      [lesson1, journal1],
      [lesson2, journal2],
    ] as const) {
      const progress = await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "IN_PROGRESS",
          startedAt: new Date(),
        },
      });
      await prisma.studentLessonWorkspace.create({
        data: {
          studentId: classroom.student.id,
          lessonProgressId: progress.id,
          journalContent: journal,
        },
      });
    }

    const res = await invokeStudentHistory(classroom, classroom.student.id);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(2);
    expect(body.pagination.totalCount).toBe(2);

    // Both workspace entries should be present
    const journals = body.data.map(
      (d: { workspace: { journalContent: unknown } | null }) => d.workspace?.journalContent,
    );
    expect(journals).toContainEqual(journal1);
    expect(journals).toContainEqual(journal2);
  });

  it("respects pageSize and page parameters", async () => {
    // Seed progress for both lessons
    for (const lesson of classroom.lessons) {
      await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "IN_PROGRESS",
          startedAt: new Date(),
        },
      });
    }

    const res = await invokeStudentHistory(classroom, classroom.student.id, 1, 1);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.pagination.page).toBe(1);
    expect(body.pagination.pageSize).toBe(1);
    expect(body.pagination.totalCount).toBe(2);
    expect(body.pagination.totalPages).toBe(2);
  });
});
