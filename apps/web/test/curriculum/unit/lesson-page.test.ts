import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/curriculum/lesson-reader", () => ({
  getLessonPlateForRead: vi.fn(),
}));

vi.mock("@thorneai/db", () => ({
  prisma: {
    classEnrollment: {
      findUnique: vi.fn(),
    },
    class: {
      findUnique: vi.fn(),
    },
    classCurriculumLesson: {
      findFirst: vi.fn(),
    },
    studentLessonProgress: {
      findUnique: vi.fn(),
    },
    lessonToolSession: {
      findFirst: vi.fn(),
    },
  },
}));

import LessonViewPage from "@/app/(dashboard)/curriculum/classes/[classId]/lessons/[lessonId]/page";

async function getMockedAuth() {
  const mod = await import("@/lib/auth/server");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@thorneai/db");
  return mod.prisma as unknown as {
    classEnrollment: { findUnique: ReturnType<typeof vi.fn> };
    class: { findUnique: ReturnType<typeof vi.fn> };
    classCurriculumLesson: { findFirst: ReturnType<typeof vi.fn> };
    studentLessonProgress: { findUnique: ReturnType<typeof vi.fn> };
    lessonToolSession: { findFirst: ReturnType<typeof vi.fn> };
  };
}

async function getMockedLessonReader() {
  const mod = await import("@/lib/curriculum/lesson-reader");
  return mod.getLessonPlateForRead as ReturnType<typeof vi.fn>;
}

describe("curriculum lesson page", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getUser = await getMockedAuth();
    getUser.mockResolvedValue({ userId: "user-1" });

    const getLessonPlateForRead = await getMockedLessonReader();
    getLessonPlateForRead.mockResolvedValue({
      plate: [{ type: "p", children: [{ text: "Doc-backed lesson" }] }],
      docId: "doc-1",
      source: "master",
    });

    const prisma = await getMockedPrisma();
    prisma.classEnrollment.findUnique.mockResolvedValue({ isActive: true });
    prisma.class.findUnique.mockResolvedValue({ teacherId: "teacher-1" });
    prisma.classCurriculumLesson.findFirst
      .mockResolvedValueOnce({
        id: "lesson-1",
        title: "Speech lesson",
        objective: "Practice an elevator pitch",
        order: 1,
        instructionContent: [],
        toolActivityConfig: { toolType: "SPEECH_COACH" },
        reflectionPrompt: null,
        durationMinutes: 15,
        vocabulary: [],
        teksCode: null,
        teksObjective: null,
        classWeekId: "week-1",
        classWeek: {
          classUnit: {
            name: "Communication",
            classCurriculum: {
              template: { iddMode: false },
            },
          },
        },
      });
    prisma.studentLessonProgress.findUnique.mockResolvedValue({
      id: "progress-1",
      status: "COMPLETED",
    });
  });

  it("does not pass toolCompletion to the lesson client", async () => {
    const element = await LessonViewPage({
      params: Promise.resolve({ classId: "class-1", lessonId: "lesson-1" }),
      searchParams: Promise.resolve({}),
    });

    expect(element.props.toolCompletion).toBeUndefined();
  });

  it("does not query lessonToolSession on server render", async () => {
    const prisma = await getMockedPrisma();

    await LessonViewPage({
      params: Promise.resolve({ classId: "class-1", lessonId: "lesson-1" }),
      searchParams: Promise.resolve({}),
    });

    expect(prisma.lessonToolSession.findFirst).not.toHaveBeenCalled();
  });
});
