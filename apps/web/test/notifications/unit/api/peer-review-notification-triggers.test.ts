import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

vi.mock("@thorneai/db", () => {
  const prisma = {
    classEnrollment: { findUnique: vi.fn() },
    peerReviewAssignment: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    class: { findUnique: vi.fn() },
  };
  return { prisma };
});

vi.mock("@/lib/notifications/service", () => ({
  notifyStudentPeerFeedbackReceived: vi.fn(),
  notifyTeacherAllPeerReviewsComplete: vi.fn(),
}));

import { PUT } from "@/app/api/curriculum/classes/[classId]/peer-reviews/[id]/route";

const CLASS_ID = "class-1";
const ASSIGNMENT_ID = "assign-1";
const LESSON_ID = "lesson-1";
const REVIEWER_ID = "reviewer-1";
const REVIEWEE_ID = "reviewee-1";
const TEACHER_ID = "teacher-1";

const DEFAULT_PARAMS = Promise.resolve({ classId: CLASS_ID, id: ASSIGNMENT_ID });

function makePutRequest(body: unknown) {
  return new Request(
    `http://localhost/api/curriculum/classes/${CLASS_ID}/peer-reviews/${ASSIGNMENT_ID}`,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

async function getAuthMock() {
  const mod = await import("@/lib/auth/server");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@thorneai/db");
  return mod.prisma as unknown as {
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    peerReviewAssignment: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    class: { findUnique: ReturnType<typeof vi.fn> };
  };
}

async function getNotificationMocks() {
  const mod = await import("@/lib/notifications/service");
  return {
    notifyStudentPeerFeedbackReceived: mod.notifyStudentPeerFeedbackReceived as ReturnType<typeof vi.fn>,
    notifyTeacherAllPeerReviewsComplete: mod.notifyTeacherAllPeerReviewsComplete as ReturnType<typeof vi.fn>,
  };
}

describe("PUT /api/curriculum/classes/[classId]/peer-reviews/[id] — notification triggers", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: REVIEWER_ID });

    const prisma = await getPrismaMock();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    prisma.peerReviewAssignment.findUnique.mockResolvedValue({
      id: ASSIGNMENT_ID,
      classId: CLASS_ID,
      lessonId: LESSON_ID,
      reviewerId: REVIEWER_ID,
      revieweeId: REVIEWEE_ID,
      submittedAt: null,
      reviewer: { name: "Alice" },
    });
    prisma.peerReviewAssignment.update.mockResolvedValue({
      id: ASSIGNMENT_ID,
      sharedItemType: "journal",
      feedback: { rating: 5 },
      submittedAt: new Date(),
      updatedAt: new Date(),
      reviewer: { id: REVIEWER_ID, name: "Alice" },
      reviewee: { id: REVIEWEE_ID, name: "Bob" },
    });
  });

  afterEach(() => vi.resetAllMocks());

  it("notifies the reviewee when feedback is first submitted", async () => {
    const prisma = await getPrismaMock();
    prisma.peerReviewAssignment.count.mockResolvedValue(2); // still pending

    const { notifyStudentPeerFeedbackReceived, notifyTeacherAllPeerReviewsComplete } =
      await getNotificationMocks();

    const req = makePutRequest({ feedback: { rating: 5 } });
    const res = await PUT(req, { params: DEFAULT_PARAMS });

    expect(res.status).toBe(200);
    expect(notifyStudentPeerFeedbackReceived).toHaveBeenCalledTimes(1);
    expect(notifyStudentPeerFeedbackReceived).toHaveBeenCalledWith({
      revieweeId: REVIEWEE_ID,
      reviewerName: "Alice",
      classId: CLASS_ID,
      lessonId: LESSON_ID,
    });
    expect(notifyTeacherAllPeerReviewsComplete).not.toHaveBeenCalled();
  });

  it("uses fallback name 'A peer' when reviewer has no name", async () => {
    const prisma = await getPrismaMock();
    prisma.peerReviewAssignment.findUnique.mockResolvedValue({
      id: ASSIGNMENT_ID,
      classId: CLASS_ID,
      lessonId: LESSON_ID,
      reviewerId: REVIEWER_ID,
      revieweeId: REVIEWEE_ID,
      submittedAt: null,
      reviewer: { name: null },
    });
    prisma.peerReviewAssignment.count.mockResolvedValue(1);

    const { notifyStudentPeerFeedbackReceived, notifyTeacherAllPeerReviewsComplete } =
      await getNotificationMocks();

    const req = makePutRequest({ feedback: { rating: 5 } });
    await PUT(req, { params: DEFAULT_PARAMS });

    expect(notifyStudentPeerFeedbackReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        revieweeId: REVIEWEE_ID,
        classId: CLASS_ID,
        lessonId: LESSON_ID,
        reviewerName: "A peer",
      }),
    );
    expect(notifyTeacherAllPeerReviewsComplete).not.toHaveBeenCalled();
  });

  it("notifies the teacher when all reviews are completed", async () => {
    const prisma = await getPrismaMock();
    prisma.peerReviewAssignment.count.mockResolvedValue(0); // none pending
    prisma.class.findUnique.mockResolvedValue({ teacherId: TEACHER_ID, name: "Math 101" });

    const { notifyStudentPeerFeedbackReceived, notifyTeacherAllPeerReviewsComplete } =
      await getNotificationMocks();

    const req = makePutRequest({ feedback: { rating: 5 } });
    await PUT(req, { params: DEFAULT_PARAMS });

    expect(notifyStudentPeerFeedbackReceived).toHaveBeenCalledTimes(1);
    expect(notifyTeacherAllPeerReviewsComplete).toHaveBeenCalledTimes(1);
    expect(notifyTeacherAllPeerReviewsComplete).toHaveBeenCalledWith({
      teacherId: TEACHER_ID,
      className: "Math 101",
      classId: CLASS_ID,
      lessonId: LESSON_ID,
    });
  });

  it("does not notify teacher when reviews are still pending", async () => {
    const prisma = await getPrismaMock();
    prisma.peerReviewAssignment.count.mockResolvedValue(3);

    const { notifyTeacherAllPeerReviewsComplete } = await getNotificationMocks();

    const req = makePutRequest({ feedback: { rating: 5 } });
    await PUT(req, { params: DEFAULT_PARAMS });

    expect(notifyTeacherAllPeerReviewsComplete).not.toHaveBeenCalled();
  });

  it("does not send notifications on revision submissions (submittedAt already set)", async () => {
    const prisma = await getPrismaMock();
    prisma.peerReviewAssignment.findUnique.mockResolvedValue({
      id: ASSIGNMENT_ID,
      classId: CLASS_ID,
      lessonId: LESSON_ID,
      reviewerId: REVIEWER_ID,
      revieweeId: REVIEWEE_ID,
      submittedAt: new Date("2026-04-01"), // already submitted
      reviewer: { name: "Alice" },
    });

    const { notifyStudentPeerFeedbackReceived, notifyTeacherAllPeerReviewsComplete } =
      await getNotificationMocks();

    const req = makePutRequest({ feedback: { rating: 4 } });
    const res = await PUT(req, { params: DEFAULT_PARAMS });

    expect(res.status).toBe(200);
    expect(notifyStudentPeerFeedbackReceived).not.toHaveBeenCalled();
    expect(notifyTeacherAllPeerReviewsComplete).not.toHaveBeenCalled();
  });
});
