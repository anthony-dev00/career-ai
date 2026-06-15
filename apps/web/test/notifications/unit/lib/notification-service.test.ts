import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => {
  const prisma = {
    userProfile: { findUnique: vi.fn() },
    notification: { create: vi.fn() },
  };
  return { prisma, Prisma: { JsonNull: null, PrismaClientKnownRequestError: class {} } };
});

vi.mock("@/lib/notifications/preferences", () => ({
  mergeNotificationPreferences: vi.fn(() => ({})),
  inAppProgressAllowed: vi.fn(() => true),
  inAppProductAllowed: vi.fn(() => true),
}));

import {
  notifyStudentPeerFeedbackReceived,
  notifyTeacherAllPeerReviewsComplete,
} from "@/lib/notifications/service";

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    userProfile: { findUnique: ReturnType<typeof vi.fn> };
    notification: { create: ReturnType<typeof vi.fn> };
  };
}

describe("notifyStudentPeerFeedbackReceived", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a PEER_REVIEW_FEEDBACK_RECEIVED notification for the reviewee", async () => {
    const prisma = await getPrismaMock();
    prisma.userProfile.findUnique.mockResolvedValue({ notificationPreferences: null });
    prisma.notification.create.mockResolvedValue({ id: "n1" });

    await notifyStudentPeerFeedbackReceived({
      revieweeId: "reviewee-1",
      reviewerName: "Alice",
      classId: "class-1",
      lessonId: "lesson-1",
    });

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "reviewee-1",
          type: "PEER_REVIEW_FEEDBACK_RECEIVED",
          title: "New peer feedback",
          message: "Alice submitted feedback on your work.",
        }),
      }),
    );

    const call = prisma.notification.create.mock.calls[0][0];
    expect(call.data.externalKey).toBeNull();
    expect(call.data.metadata).toMatchObject({
      href: "/curriculum/classes/class-1/lessons/lesson-1?tab=peer-review",
      classId: "class-1",
      lessonId: "lesson-1",
    });
  });
});

describe("notifyTeacherAllPeerReviewsComplete", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates an ALL_REVIEWS_COMPLETED notification for the teacher", async () => {
    const prisma = await getPrismaMock();
    prisma.userProfile.findUnique.mockResolvedValue({ notificationPreferences: null });
    prisma.notification.create.mockResolvedValue({ id: "n2" });

    await notifyTeacherAllPeerReviewsComplete({
      teacherId: "teacher-1",
      className: "Math 101",
      classId: "class-1",
      lessonId: "lesson-1",
    });

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "teacher-1",
          type: "ALL_REVIEWS_COMPLETED",
          title: "All peer reviews complete",
          message: "All students in Math 101 have completed their peer reviews.",
          externalKey: "all-peer-reviews:class-1:lesson-1",
        }),
      }),
    );

    const call = prisma.notification.create.mock.calls[0][0];
    expect(call.data.metadata).toMatchObject({
      href: "/curriculum/manage/classes/class-1",
      classId: "class-1",
      lessonId: "lesson-1",
    });
  });
});
