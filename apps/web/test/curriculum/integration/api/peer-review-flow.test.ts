/**
 * Integration tests for peer review cycle — THO-134
 *
 * "Verify peer review assignment and feedback cycle"
 *
 * Covers three routes:
 *
 *   POST /curriculum/classes/[classId]/lessons/[id]/peer-reviews
 *     Teacher creates peer review assignments (manual or auto-assign mode).
 *
 *   PUT /curriculum/classes/[classId]/peer-reviews/[id]
 *     Student submits feedback for an assignment they own as reviewer.
 *
 *   GET /curriculum/classes/[classId]/lessons/[id]/peer-reviews/mine
 *     Student retrieves their assignments as reviewer AND as reviewee,
 *     confirming they can read feedback once it is submitted.
 *
 * Still mocked:
 *   - `@/lib/auth/server` — the peer review routes import getUser from here,
 *     not from `@/utils/auth`.  We control identity + session claims directly.
 *   - `@/utils/auth` — used by the lesson peer-reviews POST route via
 *     validateClassAccess.
 *   - `@/lib/notifications/service` — fire-and-forget side effect.
 *   - `@/lib/server/api-errors` — suppresses stdout in CI.
 *   - `@/lib/logger` — suppresses structured log output.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyStudentPeerFeedbackReceived: vi.fn().mockResolvedValue(undefined),
  notifyTeacherAllPeerReviewsComplete: vi.fn().mockResolvedValue(undefined),
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
  sendNotification: vi.fn().mockResolvedValue(undefined),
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

vi.mock("@/lib/logger", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

import { POST as createPeerReviews, GET as getPeerReviews } from "@/app/api/curriculum/classes/[classId]/lessons/[id]/peer-reviews/route";
import { PUT as submitFeedback } from "@/app/api/curriculum/classes/[classId]/peer-reviews/[id]/route";
import { GET as getMyReviews } from "@/app/api/curriculum/classes/[classId]/lessons/[id]/peer-reviews/mine/route";
import { getUser as getAuthServerUser } from "@/lib/auth/server";
import { getUser as getUtilsAuthUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";

import { seedClassroom, type SeededClassroom } from "../../helpers/seed-classroom";

const mockLibAuthUser = vi.mocked(getAuthServerUser);
const mockUtilsAuthUser = vi.mocked(getUtilsAuthUser);

// ---------------------------------------------------------------------------
// Auth helpers — the two route groups use different auth imports
// ---------------------------------------------------------------------------

/**
 * Sets the authenticated user for routes using @/lib/auth/server (peer review
 * submit/mine routes) and @/utils/auth (lesson peer-reviews POST route).
 */
function authAs(userId: string | null, orgId?: string | null): void {
  // For routes using @/lib/auth/server (PUT submit, GET mine)
  mockLibAuthUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: orgId ?? null,
          },
        } as never)
      : null,
  });

  // For routes using @/utils/auth (POST create peer reviews)
  mockUtilsAuthUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: orgId ?? null,
          },
        } as never)
      : null,
  });
}

// ---------------------------------------------------------------------------
// Request factories
// ---------------------------------------------------------------------------

function makePost(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makePut(url: string, body: unknown): Request {
  return new Request(url, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeGet(url: string): Request {
  return new Request(url);
}

// ---------------------------------------------------------------------------
// Tests: POST /lessons/[id]/peer-reviews  (teacher creates assignments)
// ---------------------------------------------------------------------------

describe("POST /curriculum/classes/[classId]/lessons/[id]/peer-reviews", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Need at least 2 students for auto-assign to work
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 1,
      extraStudentCount: 1,
    });
  });

  async function invoke(
    classId: string,
    lessonId: string,
    body: unknown,
  ): Promise<Response> {
    return createPeerReviews(
      makePost(
        `http://localhost/api/curriculum/classes/${classId}/lessons/${lessonId}/peer-reviews`,
        body,
      ),
      { params: Promise.resolve({ classId, id: lessonId }) },
    );
  }

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, {
      sharedItemType: "JOURNAL",
    });
    expect(res.status).toBe(401);
  });

  it("returns 403 when a STUDENT tries to create assignments", async () => {
    authAs(classroom.student.id, classroom.org.id);
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, {
      sharedItemType: "JOURNAL",
    });
    expect(res.status).toBe(403);
  });

  it("returns 404 when the lesson does not belong to the class", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const res = await invoke(classroom.class.id, "no-such-lesson", {
      sharedItemType: "JOURNAL",
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: "Lesson not found" });
  });

  it("returns 400 when sharedItemType is missing", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, {});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "sharedItemType is required" });
  });

  it("auto-assigns peer review pairs and returns 201 with assignment records", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, {
      sharedItemType: "JOURNAL",
    });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);

    // Each assignment has the expected shape (classId and lessonId are not
    // included in the response select — only id, reviewerId, revieweeId,
    // sharedItemType, submittedAt, createdAt are returned)
    for (const assignment of body.data) {
      expect(assignment).toMatchObject({
        sharedItemType: "JOURNAL",
        submittedAt: null,
      });
      expect(typeof assignment.id).toBe("string");
      expect(typeof assignment.reviewerId).toBe("string");
      expect(typeof assignment.revieweeId).toBe("string");
    }

    // Persisted in DB
    const stored = await prisma.peerReviewAssignment.findMany({
      where: { classId: classroom.class.id, lessonId: classroom.lessons[0]!.id },
    });
    expect(stored.length).toBe(body.data.length);
  });

  it("teacher can create manual pairs by supplying the pairs array", async () => {
    authAs(classroom.teacher.id, classroom.org.id);

    const studentA = classroom.student.id;
    const studentB = classroom.extraStudents[0]!.id;

    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, {
      sharedItemType: "ASSESSMENT",
      pairs: [
        { reviewerId: studentA, revieweeId: studentB },
        { reviewerId: studentB, revieweeId: studentA },
      ],
    });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data).toHaveLength(2);

    const stored = await prisma.peerReviewAssignment.findMany({
      where: { classId: classroom.class.id, lessonId: classroom.lessons[0]!.id },
      select: { reviewerId: true, revieweeId: true },
    });
    expect(stored).toEqual(
      expect.arrayContaining([
        { reviewerId: studentA, revieweeId: studentB },
        { reviewerId: studentB, revieweeId: studentA },
      ]),
    );
  });

  it("returns 409 when assignments already exist and overwrite is not set", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const lessonId = classroom.lessons[0]!.id;

    // First call succeeds
    const first = await invoke(classroom.class.id, lessonId, {
      sharedItemType: "JOURNAL",
    });
    expect(first.status).toBe(201);

    // Second call without overwrite → 409
    const second = await invoke(classroom.class.id, lessonId, {
      sharedItemType: "JOURNAL",
    });
    expect(second.status).toBe(409);
  });

  it("replaces existing assignments when overwrite: true is passed", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const lessonId = classroom.lessons[0]!.id;

    const first = await invoke(classroom.class.id, lessonId, {
      sharedItemType: "JOURNAL",
    });
    expect(first.status).toBe(201);

    const second = await invoke(classroom.class.id, lessonId, {
      sharedItemType: "JOURNAL",
      overwrite: true,
    });
    expect(second.status).toBe(201);

    // Should have exactly the new set (not double)
    const stored = await prisma.peerReviewAssignment.findMany({
      where: { classId: classroom.class.id, lessonId },
    });
    const secondBody = await second.json();
    expect(stored).toHaveLength(secondBody.data.length);
  });

  it("teacher can list all assignments via GET after creation", async () => {
    authAs(classroom.teacher.id, classroom.org.id);
    const lessonId = classroom.lessons[0]!.id;

    await invoke(classroom.class.id, lessonId, { sharedItemType: "JOURNAL" });

    const res = await getPeerReviews(
      makeGet(
        `http://localhost/api/curriculum/classes/${classroom.class.id}/lessons/${lessonId}/peer-reviews`,
      ),
      { params: Promise.resolve({ classId: classroom.class.id, id: lessonId }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// Tests: PUT /peer-reviews/[id]  (student submits feedback)
// ---------------------------------------------------------------------------

describe("PUT /curriculum/classes/[classId]/peer-reviews/[id]", () => {
  let classroom: SeededClassroom;
  let assignmentId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 1,
      extraStudentCount: 1,
    });

    // Pre-create a peer review assignment: classroom.student → extraStudents[0]
    const assignment = await prisma.peerReviewAssignment.create({
      data: {
        classId: classroom.class.id,
        lessonId: classroom.lessons[0]!.id,
        reviewerId: classroom.student.id,
        revieweeId: classroom.extraStudents[0]!.id,
        sharedItemType: "JOURNAL",
      },
    });
    assignmentId = assignment.id;
  });

  async function invoke(
    classId: string,
    id: string,
    body: unknown,
  ): Promise<Response> {
    return submitFeedback(
      makePut(
        `http://localhost/api/curriculum/classes/${classId}/peer-reviews/${id}`,
        body,
      ),
      { params: Promise.resolve({ classId, id }) },
    );
  }

  it("returns 401 when unauthenticated", async () => {
    authAs(null);
    const res = await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "Great" },
    });
    expect(res.status).toBe(401);
  });

  it("returns 403 when a non-enrolled user attempts to submit feedback", async () => {
    const outsider = await prisma.user.create({
      data: { email: `outsider-pr-${classroom.class.id}@test.example` },
    });
    authAs(outsider.id);

    const res = await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "I shouldn't be here" },
    });
    expect(res.status).toBe(403);
  });

  it("returns 403 when an enrolled student who is NOT the reviewer tries to submit", async () => {
    // extraStudents[0] is the reviewee, not the reviewer
    authAs(classroom.extraStudents[0]!.id);

    const res = await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "Wrong person" },
    });
    expect(res.status).toBe(403);
  });

  it("returns 404 when the assignment does not exist", async () => {
    authAs(classroom.student.id);
    const res = await invoke(classroom.class.id, "no-such-assignment", {
      feedback: { text: "Hello" },
    });
    expect(res.status).toBe(404);
  });

  it("returns 400 when feedback is missing from the body", async () => {
    authAs(classroom.student.id);
    const res = await invoke(classroom.class.id, assignmentId, {});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "feedback is required" });
  });

  it("reviewer submits feedback and it is persisted with a submittedAt timestamp", async () => {
    authAs(classroom.student.id);

    const res = await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "Your journal shows great self-reflection!" },
    });
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.feedback).toEqual({
      text: "Your journal shows great self-reflection!",
    });
    expect(body.data.submittedAt).not.toBeNull();

    const stored = await prisma.peerReviewAssignment.findUnique({
      where: { id: assignmentId },
    });
    expect(stored?.feedback).toEqual({
      text: "Your journal shows great self-reflection!",
    });
    expect(stored?.submittedAt).toBeInstanceOf(Date);
  });

  it("reviewer can revise feedback after initial submission", async () => {
    authAs(classroom.student.id);

    await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "Initial feedback" },
    });

    const res = await invoke(classroom.class.id, assignmentId, {
      feedback: { text: "Revised feedback" },
    });
    expect(res.status).toBe(200);

    const stored = await prisma.peerReviewAssignment.findUnique({
      where: { id: assignmentId },
    });
    expect((stored?.feedback as { text: string })?.text).toBe("Revised feedback");
  });
});

// ---------------------------------------------------------------------------
// Tests: GET /lessons/[id]/peer-reviews/mine  (student reads their assignments)
// ---------------------------------------------------------------------------

describe("GET /curriculum/classes/[classId]/lessons/[id]/peer-reviews/mine", () => {
  let classroom: SeededClassroom;
  let assignmentId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 1,
      extraStudentCount: 1,
    });

    const assignment = await prisma.peerReviewAssignment.create({
      data: {
        classId: classroom.class.id,
        lessonId: classroom.lessons[0]!.id,
        reviewerId: classroom.student.id,
        revieweeId: classroom.extraStudents[0]!.id,
        sharedItemType: "JOURNAL",
      },
    });
    assignmentId = assignment.id;
  });

  async function invoke(
    classId: string,
    lessonId: string,
    userId: string | null,
  ): Promise<Response> {
    authAs(userId);
    return getMyReviews(
      makeGet(
        `http://localhost/api/curriculum/classes/${classId}/lessons/${lessonId}/peer-reviews/mine`,
      ),
      { params: Promise.resolve({ classId, id: lessonId }) },
    );
  }

  it("returns 401 when unauthenticated", async () => {
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, null);
    expect(res.status).toBe(401);
  });

  it("returns 403 when a non-enrolled user calls the endpoint", async () => {
    const outsider = await prisma.user.create({
      data: { email: `outsider-mine-${classroom.class.id}@test.example` },
    });
    const res = await invoke(classroom.class.id, classroom.lessons[0]!.id, outsider.id);
    expect(res.status).toBe(403);
  });

  it("reviewer sees their asReviewer assignment before submitting", async () => {
    const res = await invoke(
      classroom.class.id,
      classroom.lessons[0]!.id,
      classroom.student.id,
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.asReviewer).toHaveLength(1);
    expect(body.data.asReviewer[0]).toMatchObject({
      id: assignmentId,
      sharedItemType: "JOURNAL",
      submittedAt: null,
    });
    expect(body.data.asReviewee).toHaveLength(0);
  });

  it("reviewee sees the submitted feedback in asReviewee after reviewer submits", async () => {
    // Reviewer submits feedback
    await prisma.peerReviewAssignment.update({
      where: { id: assignmentId },
      data: {
        feedback: { text: "Well done!" },
        submittedAt: new Date(),
      },
    });

    // Reviewee (extraStudents[0]) calls /mine
    const res = await invoke(
      classroom.class.id,
      classroom.lessons[0]!.id,
      classroom.extraStudents[0]!.id,
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.asReviewee).toHaveLength(1);
    expect(body.data.asReviewee[0]).toMatchObject({
      id: assignmentId,
      feedback: { text: "Well done!" },
    });
    expect(body.data.asReviewee[0].submittedAt).not.toBeNull();
    expect(body.data.asReviewer).toHaveLength(0);
  });

  it("returns 404 for a lesson that does not belong to the class", async () => {
    const res = await invoke(
      classroom.class.id,
      "no-such-lesson",
      classroom.student.id,
    );
    expect(res.status).toBe(404);
  });
});
