/**
 * Integration tests for the journal / workspace widget APIs.
 *
 * Covers the THO-134 acceptance criterion:
 *   - "use journal" — students can write and read journalContent
 *   - "workspace data persists between sessions" — a second independent
 *     request (new NextRequest object) returns exactly what was saved
 *
 * Routes under test:
 *   GET  /curriculum/classes/[classId]/lessons/[id]/workspace
 *   PUT  /curriculum/classes/[classId]/lessons/[id]/workspace
 *
 * Still mocked:
 *   - `@/utils/auth`        — inject any userId without a real session
 *   - `@/lib/server/api-errors` — suppress log noise during tests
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

import {
  GET,
  PUT,
} from "@/app/api/curriculum/classes/[classId]/lessons/[id]/workspace/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import { seedClassroom, type SeededClassroom } from "../../helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);

function authAs(userId: string | null): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

function makeGetRequest(classId: string, lessonId: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`,
    { method: "GET" },
  );
}

function makePutRequest(
  classId: string,
  lessonId: string,
  body: unknown,
): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/lessons/${lessonId}/workspace`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

async function invokeGet(classroom: SeededClassroom, lessonId: string) {
  return GET(makeGetRequest(classroom.class.id, lessonId), {
    params: Promise.resolve({ classId: classroom.class.id, id: lessonId }),
  });
}

async function invokePut(
  classroom: SeededClassroom,
  lessonId: string,
  body: unknown,
) {
  return PUT(makePutRequest(classroom.class.id, lessonId, body), {
    params: Promise.resolve({ classId: classroom.class.id, id: lessonId }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────

describe("GET /curriculum/classes/[classId]/lessons/[id]/workspace (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    authAs(classroom.student.id);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokeGet(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 403 when student is not enrolled in the class", async () => {
    const outsider = await prisma.user.create({
      data: { email: `outsider-workspace-get-${classroom.class.id}@test.example` },
    });
    authAs(outsider.id);

    const res = await invokeGet(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(403);
  });

  it("returns 403 when enrollment is inactive", async () => {
    await prisma.classEnrollment.update({
      where: {
        classId_studentId: {
          classId: classroom.class.id,
          studentId: classroom.student.id,
        },
      },
      data: { isActive: false },
    });

    const res = await invokeGet(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(403);
  });

  it("returns { data: null } when no progress record exists yet", async () => {
    const res = await invokeGet(classroom, classroom.lessons[0].id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ data: null });
  });

  it("returns { data: null } when progress exists but no workspace row", async () => {
    const lesson = classroom.lessons[0];
    await prisma.studentLessonProgress.create({
      data: {
        userId: classroom.student.id,
        classId: classroom.class.id,
        classLessonId: lesson.id,
        status: "IN_PROGRESS",
        startedAt: new Date(),
      },
    });

    const res = await invokeGet(classroom, lesson.id);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ data: null });
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("PUT /curriculum/classes/[classId]/lessons/[id]/workspace (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    authAs(classroom.student.id);
  });

  // ── Auth + enrollment ───────────────────────────────────────────────────

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invokePut(classroom, classroom.lessons[0].id, {
      journalContent: { text: "hello" },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 403 when student is not enrolled", async () => {
    const outsider = await prisma.user.create({
      data: { email: `outsider-workspace-put-${classroom.class.id}@test.example` },
    });
    authAs(outsider.id);

    const res = await invokePut(classroom, classroom.lessons[0].id, {
      journalContent: { text: "hello" },
    });
    expect(res.status).toBe(403);
  });

  it("returns 403 when enrollment is inactive", async () => {
    await prisma.classEnrollment.update({
      where: {
        classId_studentId: {
          classId: classroom.class.id,
          studentId: classroom.student.id,
        },
      },
      data: { isActive: false },
    });

    const res = await invokePut(classroom, classroom.lessons[0].id, {
      journalContent: { text: "hello" },
    });
    expect(res.status).toBe(403);
  });

  // ── Validation ──────────────────────────────────────────────────────────

  it("returns 400 when body is invalid JSON", async () => {
    const req = new NextRequest(
      `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${classroom.lessons[0].id}/workspace`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: "not-json{{",
      },
    );
    const res = await PUT(req, {
      params: Promise.resolve({
        classId: classroom.class.id,
        id: classroom.lessons[0].id,
      }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when body has no workspace fields", async () => {
    const res = await invokePut(classroom, classroom.lessons[0].id, {});
    expect(res.status).toBe(400);
  });

  it("returns 404 when lesson does not exist", async () => {
    const res = await invokePut(classroom, "no-such-lesson", {
      journalContent: { text: "hello" },
    });
    expect(res.status).toBe(404);
  });

  it("returns 404 when lesson belongs to another class", async () => {
    const otherClass = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
    const foreignLesson = otherClass.lessons[0];

    const res = await invokePut(classroom, foreignLesson.id, {
      journalContent: { text: "hello" },
    });
    expect(res.status).toBe(404);
  });

  // ── Journal / workspace write ────────────────────────────────────────────

  it("creates a workspace row (and progress row) when student writes journal for the first time", async () => {
    const lesson = classroom.lessons[0];
    const journalPayload = { text: "Today I learned about budgeting." };

    const res = await invokePut(classroom, lesson.id, {
      journalContent: journalPayload,
    });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.journalContent).toEqual(journalPayload);

    // Verify DB row was created
    const progress = await prisma.studentLessonProgress.findUnique({
      where: {
        userId_classLessonId: {
          userId: classroom.student.id,
          classLessonId: lesson.id,
        },
      },
    });
    expect(progress).not.toBeNull();
    expect(progress?.status).toBe("IN_PROGRESS");

    const workspace = await prisma.studentLessonWorkspace.findUnique({
      where: { lessonProgressId: progress!.id },
    });
    expect(workspace).not.toBeNull();
    expect(workspace?.journalContent).toEqual(journalPayload);
  });

  it("updates goalPlanData without touching journalContent (partial field merge)", async () => {
    const lesson = classroom.lessons[0];
    const journalPayload = { text: "My first entry" };

    // Write journal first
    await invokePut(classroom, lesson.id, { journalContent: journalPayload });

    const goalPlan = {
      templateType: "career",
      title: "My Career Plan",
      sections: [],
      milestones: [],
      lastUpdated: new Date().toISOString(),
    };

    // Write goalPlan separately
    const res = await invokePut(classroom, lesson.id, { goalPlanData: goalPlan });
    expect(res.status).toBe(200);

    // Both fields must survive in DB
    const progress = await prisma.studentLessonProgress.findUnique({
      where: {
        userId_classLessonId: {
          userId: classroom.student.id,
          classLessonId: lesson.id,
        },
      },
    });
    const workspace = await prisma.studentLessonWorkspace.findUnique({
      where: { lessonProgressId: progress!.id },
    });
    expect(workspace?.journalContent).toEqual(journalPayload);
    expect(workspace?.goalPlanData).toEqual(goalPlan);
  });

  it("updates existing workspace on second PUT (no duplicate rows)", async () => {
    const lesson = classroom.lessons[0];

    await invokePut(classroom, lesson.id, {
      journalContent: { text: "Draft entry" },
    });

    const updatedContent = { text: "Revised entry" };
    await invokePut(classroom, lesson.id, {
      journalContent: updatedContent,
    });

    const progress = await prisma.studentLessonProgress.findUnique({
      where: {
        userId_classLessonId: {
          userId: classroom.student.id,
          classLessonId: lesson.id,
        },
      },
    });

    // Must be exactly one progress row
    const progressCount = await prisma.studentLessonProgress.count({
      where: { userId: classroom.student.id, classLessonId: lesson.id },
    });
    expect(progressCount).toBe(1);

    // Must be exactly one workspace row
    const workspaceCount = await prisma.studentLessonWorkspace.count({
      where: { lessonProgressId: progress!.id },
    });
    expect(workspaceCount).toBe(1);

    const workspace = await prisma.studentLessonWorkspace.findUnique({
      where: { lessonProgressId: progress!.id },
    });
    expect(workspace?.journalContent).toEqual(updatedContent);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("Workspace data persists between sessions (THO-134 key criterion)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    authAs(classroom.student.id);
  });

  it("GET after PUT returns the saved journalContent (simulates page reload)", async () => {
    const lesson = classroom.lessons[0];
    const payload = { text: "Persisted journal entry" };

    // Session 1: student writes data
    const putRes = await invokePut(classroom, lesson.id, {
      journalContent: payload,
    });
    expect(putRes.status).toBe(200);

    // Session 2: new request — student reloads page and reads data back
    const getRes = await invokeGet(classroom, lesson.id);
    expect(getRes.status).toBe(200);

    const body = await getRes.json();
    expect(body.data).not.toBeNull();
    expect(body.data.journalContent).toEqual(payload);
  });

  it("GET after multiple PUTs returns the most recent value for each field", async () => {
    const lesson = classroom.lessons[0];

    const journalV1 = { text: "First pass" };
    const journalV2 = { text: "Second pass — this is the final version" };
    const financialData = { monthlyBudget: 1200, savings: 300 };

    await invokePut(classroom, lesson.id, { journalContent: journalV1 });
    await invokePut(classroom, lesson.id, { financialPlanData: financialData });
    await invokePut(classroom, lesson.id, { journalContent: journalV2 });

    const getRes = await invokeGet(classroom, lesson.id);
    expect(getRes.status).toBe(200);

    const body = await getRes.json();
    expect(body.data.journalContent).toEqual(journalV2);
    expect(body.data.financialPlanData).toEqual(financialData);
  });

  it("one student cannot read another student's workspace", async () => {
    const lesson = classroom.lessons[0];
    const secondStudent = await prisma.user.create({
      data: { email: `second-student-workspace-${classroom.class.id}@test.example` },
    });
    await prisma.organizationMember.create({
      data: {
        userId: secondStudent.id,
        organizationId: classroom.org.id,
        role: "STUDENT",
      },
    });
    await prisma.classEnrollment.create({
      data: { classId: classroom.class.id, studentId: secondStudent.id, isActive: true },
    });

    // Student 1 writes their journal
    authAs(classroom.student.id);
    await invokePut(classroom, lesson.id, {
      journalContent: { text: "Private thoughts of student 1" },
    });

    // Student 2 reads the workspace endpoint — gets their OWN (empty) workspace
    authAs(secondStudent.id);
    const getRes = await invokeGet(classroom, lesson.id);
    expect(getRes.status).toBe(200);
    const body = await getRes.json();
    // Student 2 has no progress yet → returns null (not student 1's data)
    expect(body.data).toBeNull();
  });

  it("assessment responses persist between sessions", async () => {
    const lesson = classroom.lessons[0];
    const responses = { q1: "A", q2: "B", q3: "C" };

    await invokePut(classroom, lesson.id, { assessmentResponses: responses });

    const getRes = await invokeGet(classroom, lesson.id);
    expect(getRes.status).toBe(200);
    const body = await getRes.json();
    expect(body.data.assessmentResponses).toEqual(responses);
  });

  it("activitySteps and careerSearchHistory persist between sessions", async () => {
    const lesson = classroom.lessons[0];
    const steps = [{ id: "1", text: "Step one", done: true }];
    const searchHistory = [{ query: "software engineer", timestamp: "2024-01-01" }];

    await invokePut(classroom, lesson.id, {
      activitySteps: steps,
      careerSearchHistory: searchHistory,
    });

    const getRes = await invokeGet(classroom, lesson.id);
    expect(getRes.status).toBe(200);
    const body = await getRes.json();
    expect(body.data.activitySteps).toEqual(steps);
    expect(body.data.careerSearchHistory).toEqual(searchHistory);
  });
});
